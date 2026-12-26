// Quantizes a GLB from build.py and writes it gzipped as palace.bin.
// npm i --no-save @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions
// node madrid-palace/compress.mjs /tmp/palace.glb
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune, quantize, weld} from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(process.argv[2]);
await doc.transform(weld(), quantize({quantizePosition:16, quantizeNormal:8, quantizeColor:8}), prune({keepAttributes:true}));
const out = gzipSync(await io.writeBinary(doc), {level:9});
writeFileSync(new URL('./palace.bin', import.meta.url), out);
console.log(`palace.bin ${(out.length/1e6).toFixed(2)} MB`);
