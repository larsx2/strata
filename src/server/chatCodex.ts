import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import * as S from "effect/Schema";
import { modelSlug } from "../assistant/chat.ts";

export class ChatFailure extends Error {
  constructor(
    readonly status: number,
    message?: string,
  ) {
    super(message);
  }
}
const loginRequired = () => new ChatFailure(401, "Sign in to Codex with ChatGPT");
const environmentOverride = () => new ChatFailure(409, "Remove ~/.codex/.env");
const modelUnavailable = () => new ChatFailure(422, "No compatible ChatGPT model available");

const ModelList = S.fromJsonString(
  S.Struct({
    models: S.Array(
      S.Struct({
        slug: S.String,
        visibility: S.String,
        priority: S.Number,
        input_modalities: S.optionalKey(S.NullOr(S.Array(S.String))),
      }),
    ),
  }),
);
type Model = (typeof ModelList.Type)["models"][number];
const decodeModels = S.decodeUnknownSync(ModelList);

function preferredModel(output: string) {
  const { models } = decodeModels(output);
  let best: Model | undefined;
  for (const model of models) {
    if (model.visibility !== "list" || !modelSlug.test(model.slug)) continue;
    if (!model.input_modalities?.includes("text") || !model.input_modalities.includes("image"))
      continue;
    if (!best || model.priority < best.priority) best = model;
  }
  if (!best) throw modelUnavailable();
  return best.slug;
}

// Take only the account's model ID. The coding catalog also registers tools such as apply_patch.
const catalog = (model: string, instructions: string) =>
  JSON.stringify({
    models: [
      {
        slug: model,
        display_name: model,
        model_messages: { instructions_template: instructions },
        visibility: "list",
        priority: 1,
        supported_in_api: true,
        supported_reasoning_levels: [{ effort: "low", description: "Low" }],
        default_reasoning_level: "low",
        input_modalities: ["text", "image"],
        shell_type: "disabled",
        apply_patch_tool_type: null,
        experimental_supported_tools: [],
        node_repl_disabled: true,
        support_verbosity: false,
        truncation_policy: { mode: "tokens", limit: 10000 },
      },
    ],
  });
const settings = [
  'model_provider="openai"',
  'cli_auth_credentials_store="file"',
  'forced_login_method="chatgpt"',
  'approval_policy="never"',
  'approvals_reviewer="user"',
  'web_search="disabled"',
  'history.persistence="none"',
  'shell_environment_policy.inherit="none"',
  "sandbox_workspace_write.network_access=false",
  "project_doc_max_bytes=0",
  "agents.enabled=false",
  "features.goals=false",
  "include_environment_context=false",
  "include_permissions_instructions=false",
  "features.skip_host_skill_discovery=true",
  "skills.bundled.enabled=false",
  "skills.include_instructions=false",
  "tools.update_plan.enabled=false",
  "tools.experimental_request_user_input.enabled=false",
  "analytics.enabled=false",
  "feedback.enabled=false",
  "check_for_update_on_startup=false",
  "mcp_servers={}",
  ...[
    "shell_tool",
    "shell_snapshot",
    "view_image",
    "apps",
    "plugins",
    "remote_plugin",
    "hooks",
    "tool_suggest",
    "multi_agent",
    "multi_agent_v2",
    "memories",
    "image_generation",
    "browser_use",
    "computer_use",
    "code_mode",
    "sleep_tool",
    "skill_search",
    "skill_mcp_dependency_install",
  ].map((feature) => `features.${feature}=false`),
];

// Never forward API keys, gateway overrides, proxy credentials or debug configuration.
async function run(
  cwd: string,
  signal: AbortSignal,
  args: string[],
  input?: string,
): Promise<string> {
  signal.throwIfAborted();
  const login = args[0] === "login";
  const limit = args[0] === "debug" ? 4 * 1024 * 1024 : 65536;
  const child = spawn("codex", args, {
    cwd,
    detached: true,
    env: {
      PATH: process.env.PATH,
      HOME: cwd,
      CODEX_HOME: join(homedir(), ".codex"),
      RUST_LOG: "off",
    },
  });
  const stop = () => {
    // The npm launcher may have spawned the actual binary. Stop the whole group.
    if (!child.pid) return;
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
  };
  let output = "";
  const stream = login ? child.stderr : child.stdout;
  (login ? child.stdout : child.stderr).resume();
  stream.setEncoding("utf8");
  stream.on("data", (text: string) => {
    if (output.length + text.length > limit) stop();
    else output += text;
  });
  signal.addEventListener("abort", stop, { once: true });
  try {
    const closed: Promise<unknown[]> = once(child, "close");
    child.stdin.once("error", stop);
    child.stdin.end(input);
    const [code] = await closed;
    signal.throwIfAborted();
    if (login && (code !== 0 || output.trim() !== "Logged in using ChatGPT")) throw loginRequired();
    if (code !== 0) throw new Error("Codex unavailable");
    return output;
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

export async function runCodex(
  instructions: string,
  schema: string,
  input: string,
  image: Buffer | undefined,
  signal: AbortSignal,
): Promise<{ model: string; output: string }> {
  signal.throwIfAborted();
  // Codex loads this file before parsing --ignore-user-config, even with an empty env.
  if (existsSync(join(homedir(), ".codex", ".env"))) throw environmentOverride();
  const cwd = await mkdtemp(join(tmpdir(), "strata-chat-"));
  try {
    const account = ["-c", 'cli_auth_credentials_store="file"', "-c", 'model_provider="openai"'];
    await run(cwd, signal, ["login", "status", ...account]);
    const model = preferredModel(await run(cwd, signal, ["debug", "models", ...account]));
    signal.throwIfAborted();
    await writeFile(join(cwd, "schema.json"), schema);
    await writeFile(join(cwd, "catalog.json"), catalog(model, instructions));
    if (image) await writeFile(join(cwd, "image.jpg"), image, { mode: 0o600 });
    const overrides = [
      ...settings,
      `model_catalog_json=${JSON.stringify(join(cwd, "catalog.json"))}`,
      `sqlite_home=${JSON.stringify(cwd)}`,
      `log_dir=${JSON.stringify(cwd)}`,
    ];
    const output = await run(
      cwd,
      signal,
      [
        "exec",
        "--strict-config",
        "--ignore-user-config",
        "--ignore-rules",
        "--ephemeral",
        "--skip-git-repo-check",
        "--sandbox",
        "read-only",
        "--model",
        model,
        ...overrides.flatMap((value) => ["-c", value]),
        "--output-schema",
        "schema.json",
        ...(image ? ["--image", "image.jpg"] : []),
        "-",
      ],
      input,
    );
    return { model, output };
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
