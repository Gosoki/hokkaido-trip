// 把 spots_data.json 注入 hokkaido-loop.html：景点数据 + 地图标点/弹出卡片/列表的代码（spots_client.js）+ 样式（spots.css）。可重复运行。
// 用法：node tools/build_spots.js hokkaido-loop.html tools/spots_data.json
// 页面里「景点」那一节的 HTML（<!-- SPOTS-SEC-BEGIN --> … END）直接在页面里改，这个脚本不动它。
const fs = require('fs');
const path = require('path');
const [, , PAGE, DATA] = process.argv;
let h = fs.readFileSync(PAGE, 'utf8');
const spots = JSON.parse(fs.readFileSync(DATA, 'utf8'));
const order = { go: 0, luck: 1, ski: 2, skip: 3 };
// 按种类分组，同组内先按评分高→低，同分按路线大致顺序（数据里的顺序）
const sorted = spots.map((s, i) => [s, i]).sort((a, b) => order[a[0].kind] - order[b[0].kind] || (b[0].score || 0) - (a[0].score || 0) || a[1] - b[1]).map(x => x[0]);
const client = fs.readFileSync(path.join(__dirname, 'spots_client.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'spots.css'), 'utf8');

const code = `/* SPOTS-BEGIN */\nconst SPOTS = ${JSON.stringify(sorted).replace(/\},\{/g, '},\n  {')};\n${client.trimEnd()}\n/* SPOTS-END */`;
const block = (str, a, b, val) => {
  const i = str.indexOf(a), j = str.indexOf(b);
  if (i < 0 || j < i) throw new Error('marker ' + a);
  return str.slice(0, i) + val + str.slice(j + b.length);
};
h = block(h, '/* SPOTS-CSS-BEGIN */', '/* SPOTS-CSS-END */', `/* SPOTS-CSS-BEGIN */\n${css.trimEnd()}\n/* SPOTS-CSS-END */`);
h = block(h, '/* SPOTS-BEGIN */', '/* SPOTS-END */', code);
fs.writeFileSync(PAGE, h);
console.log('ok', spots.length);
