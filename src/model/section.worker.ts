import { createSectioner } from "./section";

export interface Cut {
  storey: number | null;
  height: number;
}

type Request = { source: Parameters<typeof createSectioner> } | Cut;
let section: ReturnType<typeof createSectioner>;
self.onmessage = ({ data }: MessageEvent<Request>) => {
  if ("source" in data) {
    section = createSectioner(...data.source);
    return;
  }
  const plan = section(data.storey, data.height);
  postMessage({ cut: data, plan });
};
