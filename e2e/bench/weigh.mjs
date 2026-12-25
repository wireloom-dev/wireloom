// What imports add to an application with `<wire-loom>`, in compressed bytes. Prints JSON.
//   node weigh.mjs '{"history": "export { WlHistory } from \"@wireloom/plugins/history\";"}'
import { gzipSync } from 'node:zlib';
import { bundleOfApplication } from '../../tools/build/bundle.mjs';

const flow = "export { Wireloom } from '@wireloom/core';";
const weigh = async (contents) => gzipSync((await bundleOfApplication(contents)).now).length;

const alone = await weigh(flow);
const bytes = {};
for (const [name, imports] of Object.entries(JSON.parse(process.argv[2]))) {
  bytes[name] = (await weigh(`${flow}\n${imports}`)) - alone;
}
console.log(JSON.stringify(bytes));
