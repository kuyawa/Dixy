import { toText, toDixy, loadDixyFile, saveDixyFile } from "./dixy.js";

const dixy = await loadDixyFile('invoice.dix')
const text = toText(dixy);

console.log(JSON.stringify(dixy,null,2));
console.log();
console.log(text);
