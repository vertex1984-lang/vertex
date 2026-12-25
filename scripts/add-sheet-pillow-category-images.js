const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const SOURCE = 'G:/床单枕套/床单枕套';
const PRODUCTS = path.join(ROOT, 'public', 'images', 'products');
const OUTPUT = path.join(ROOT, 'src', 'data', 'bedding-category-card-images.ts');

const MAPPING = [
  [1, 'MK-FLAX4-FLAX-QUEEN'],
  [2, 'MK-OTOILE4-OLIVE-QUEEN'],
  [3, 'MK-MOCHA4-MOCHA-QUEEN'],
  [4, 'MK-USKETCH4-UMBER-QUEEN'],
  [5, 'MK-STOILE4-SEPIA-QUEEN'],
  [6, 'MK-ISTRIPE4-INDIGO-QUEEN'],
  [7, 'MK-TOILE4-SCARLET-QUEEN'],
  [8, 'MK-SATFL4-SATIN-QUEEN'],
  [9, 'MK-SFLORAL4-SEPIAF-QUEEN'],
  [10, 'MK-RSTRIPE4-ROSE-QUEEN'],
  [11, 'MK-TBLOOM4-TAUPE-QUEEN'],
  [12, 'MK-CMILK4-CMILK-QUEEN'],
  [13, 'MK-SKROSE4-IVORY-QUEEN'],
  [14, 'MK-CHERRY4-BLOOM-QUEEN'],
  [15, 'MK-NUDEP4-NUDEP-QUEEN'],
  [16, 'MK-CHAMP4-CREAM-QUEEN'],
  [17, 'MK-EUCAL4-EUCAL-QUEEN'],
  [18, 'MK-SKYBL4-SKYBL-QUEEN'],
  [19, 'MK-YNPLAID4-YNPLAID-QUEEN'],
  [20, 'MK-PINGH4-PINGH-QUEEN'],
  [21, 'MK-CPLAID4-CPLAID-QUEEN'],
  [22, 'MK-JPINK4-JPINK-QUEEN'],
  [23, 'MK-JGRN4-JGRN-QUEEN'],
  [24, 'MK-JVIO4-JVIO-QUEEN'],
  [25, 'MK-JBLUG4-JBLUG-QUEEN'],
  [26, 'MK-JROSE4-JROSE-QUEEN'],
  [27, 'MK-JYEL4-JYEL-QUEEN'],
  [28, 'MK-JOLIV4-JOLIV-QUEEN'],
  [29, 'MK-JAPRI4-JAPRI-QUEEN'],
  [30, 'MK-JCAMEL4-JCAMEL-QUEEN'],
  [31, 'MK-JGREY4-JGREY-QUEEN'],
  [32, '1071466105053-C6'],
  [33, '1071466105053-C3'],
  [34, '1071466105053-C4'],
  [35, '1071466105053-C7'],
  [36, '1071466105053-C2'],
  [37, '1071466105053-C5'],
  [38, '1071466105053-C8'],
  [39, 'POMPOM4-VINE-DUVET'],
  [40, 'POMPOM4-DAMASK-QUEEN'],
  [41, 'POMPOM4-LEAF-QUEEN'],
  [42, 'POMPOM4-INK-QUEEN'],
  [43, 'POMPOM4-BLUSH-QUEEN'],
  [44, 'POMPOM4-BLOOM-QUEEN'],
];

function sourceName(n, pillow) {
  if (n === 2 && pillow) return '2.2.png';
  return pillow ? `${n}.1.png` : `${n}.png`;
}

(async () => {
  if (MAPPING.length !== 44 || new Set(MAPPING.map(([, asin]) => asin)).size !== 44) {
    throw new Error('Mapping must contain 44 unique products');
  }

  const sheetEntries = [];
  const pillowEntries = [];
  for (const [n, asin] of MAPPING) {
    const dir = path.join(PRODUCTS, asin);
    if (!fs.existsSync(dir)) throw new Error(`Missing product directory: ${asin}`);
    for (const [pillow, outputName] of [[false, 'sheet-category-main.webp'], [true, 'pillow-category-main.webp']]) {
      const src = path.join(SOURCE, sourceName(n, pillow));
      if (!fs.existsSync(src)) throw new Error(`Missing source image: ${src}`);
      const dest = path.join(dir, outputName);
      await sharp(src).resize(1200, 1600, { fit: 'cover' }).webp({ quality: 82 }).toFile(dest);
      const meta = await sharp(dest).metadata();
      if (meta.width !== 1200 || meta.height !== 1600) throw new Error(`Invalid output dimensions: ${dest}`);
      const entry = `  '${asin.toLowerCase()}': '/images/products/${asin}/${outputName}',`;
      if (pillow) pillowEntries.push(entry);
      else sheetEntries.push(entry);
    }
    console.log(`${String(n).padStart(2, '0')} → ${asin}`);
  }

  const text = `export const SHEET_CATEGORY_CARD_IMAGES: Record<string, string> = {\n${sheetEntries.join('\n')}\n};\n\nexport const PILLOW_CATEGORY_CARD_IMAGES: Record<string, string> = {\n${pillowEntries.join('\n')}\n};\n`;
  fs.writeFileSync(OUTPUT, text);
  console.log(`Created 88 category images and ${path.relative(ROOT, OUTPUT)}`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
