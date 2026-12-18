// Context and saved action results mix prose and JSON fragments, sometimes cut mid-field.
// Match paths with spaces through the filename, or up to the next field or evidence boundary.
const rootedPath =
  /(?:\bfile:[/\\]|\b[a-z]:[/\\]|(?<![\p{L}\p{N}])\\\\|(?:~[\w.-]*|\.\.?)[/\\]|(?<!https?:|[\p{L}\p{N}/])\/(?=\S))[^"\r\n]*?(?:\.[a-z0-9]{1,12}(?=[\s"',;!?)\]]|\.(?:\s|$)|$)|(?=["\r\n]| · | \(#\d+\)|$))/giu;
// A bare relative path needs a filename extension or a second separator: A/B is a room label.
const relativePath =
  /(?<=^|[\s"'“(=])[^"'\\/\s:]+[/\\]+(?:[^\s"\\/:]+[/\\]+)*(?:[^"\\/\r\n:]*?\.[a-z]\w*\b|[^\s"\\/:]+[/\\]+[^\s"]*)/giu;
// Strip userinfo, signed links and fragments, including query strings on relative links.
const privateUrl = /\bhttps?:\/\/[^\s"<>?#@]*[?#@][^\s"<>]*|\?[^\s"<>?=]+=[^\s"<>]*/giu;

export const credentialProperty =
  /pass[\s_-]*(?:word|phrase|code|wd)|pwd|tokens?|secrets?|credentials?|authorization|bearer|cookies?|session[\s_-]*id|connection[\s_-]*string|(?:api|access|private|public|auth|client|signing|encryption|license|storage|master)[\s_-]*keys?|(?<![a-z])keys?\b/iu;
// Saved lookups can contain unquoted, multi-word values. Don't guess where a password ends.
const credentialValue = new RegExp(
  String.raw`(?:${credentialProperty.source})(?:["']?\s*[:=]|\s+|","|\.)[\s\S]*`,
  "giu",
);
const accessToken = /\b(?:sk-|gh[pousr]_|github_pat_|eyJ[\w-]+\.)[\w.-]+/gu;

export function redactSharedText(text: string) {
  return text
    .replace(privateUrl, "…")
    .replace(rootedPath, "…")
    .replace(relativePath, "…")
    .replace(credentialValue, "…")
    .replace(accessToken, "…");
}

// Filter property/value pairs together and redact string values before JSON escaping or clipping.
export function sharedJson(data: unknown) {
  return JSON.stringify(data, (key, value: unknown) => {
    if (
      key === "criteria" &&
      typeof value === "object" &&
      value !== null &&
      "property" in value &&
      typeof value.property === "string" &&
      credentialProperty.test(value.property)
    )
      return "…";
    return typeof value === "string" ? redactSharedText(value) : value;
  });
}
