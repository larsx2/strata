/// <reference types="vite-plus/client" />
import { expect, test } from "vite-plus/test";
import house from "../../fixtures/models/Building-Architecture.ifc?raw";
import { withIfc } from "./reader";
import { roofAssemblyIds } from "./roof";

test.each([
  ["reversed", ""],
  ["cyclic", "#402=IFCRELAGGREGATES('0FVwMR1c51i8Oxdl3Dhtjj',#1,$,$,#285,(#252));"],
])("cutaway removes both slabs from a %s roof assembly", async (_, cycle) => {
  // #269 now links the subassembly to both slabs before #401 links the roof to it.
  const nested = house.replace(
    "#252,(#261,#285));",
    `#400,(#261,#285));
#400=IFCELEMENTASSEMBLY('0FVwMR1c51i8Oxdl3Dhtjk',#1,'Roof assembly',$,$,$,$,$,$,.NOTDEFINED.);
#401=IFCRELAGGREGATES('0FVwMR1c51i8Oxdl3Dhtjl',#1,$,$,#252,(#400));
${cycle}`,
  );
  const roofs = await withIfc(new TextEncoder().encode(nested), (_snapshot, api, handle) =>
    roofAssemblyIds(api, handle),
  );
  expect(roofs).toEqual(new Set([252, 400, 261, 285]));
});
