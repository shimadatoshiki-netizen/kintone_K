import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dictDir = path.join(ROOT, "node_modules", "kuromoji", "dict");
const outDirs = [
  path.join(ROOT, "customize", "apps", "dev", "355_連絡帳_サドルテスト", "src", "vendor"),
  path.join(ROOT, "customize", "apps", "dev", "350_連絡帳", "src", "vendor"),
];

const groups = [
  { name: "kuromoji-dict-a.js", files: ["tid_pos.dat.gz", "base.dat.gz"] },
  {
    name: "kuromoji-dict-b.js",
    files: [
      "check.dat.gz",
      "cc.dat.gz",
      "tid.dat.gz",
      "tid_map.dat.gz",
      "unk.dat.gz",
      "unk_char.dat.gz",
      "unk_compat.dat.gz",
      "unk_invoke.dat.gz",
      "unk_map.dat.gz",
      "unk_pos.dat.gz"
    ]
  }
];

if (!fs.existsSync(dictDir)) {
  throw new Error("kuromoji dict がありません。npm install kuromoji を実行してください。");
}

for (const outDir of outDirs) {
  fs.mkdirSync(outDir, { recursive: true });
}

for (const group of groups) {
  let body = "(function (g) {\n  g.__KUROMOJI_DICT__ = g.__KUROMOJI_DICT__ || {};\n";
  for (const file of group.files) {
    const abs = path.join(dictDir, file);
    if (!fs.existsSync(abs)) {
      throw new Error("dict ファイルがありません: " + abs);
    }
    const b64 = fs.readFileSync(abs).toString("base64");
    body += "  g.__KUROMOJI_DICT__[" + JSON.stringify(file) + "] = " + JSON.stringify(b64) + ";\n";
    console.log(group.name, file, Math.round(b64.length / 1024) + "KB base64");
  }
  body += "})(this);\n";
  for (const outDir of outDirs) {
    const out = path.join(outDir, group.name);
    fs.writeFileSync(out, body);
    console.log("wrote", out, Math.round(fs.statSync(out).size / 1024 / 1024 * 10) / 10 + "MB");
  }
}
