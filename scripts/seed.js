/*
 * Fills MySQL with a dummy catalogue.
 *
 * The wording is deliberate. Several products say "house" or "household"
 * where a shopper would type "home"; some say "book shelf" and others
 * "bookshelf"; Indian English terms (almirah, tiffin, mixie, dustbin) appear
 * only in one of their several forms. That is what makes the vocabulary gap
 * visible in the demo instead of merely asserted.
 */

const mysql = require('mysql2/promise');
const config = require('../src/config');

// No brand contains the word "home": the whole point is that it appears
// nowhere in the catalogue, so a shopper typing it finds nothing by luck.
const BRANDS = ['Nestra', 'Pinewick', 'Arovia', 'Satvik', 'Breva', 'Terrafine', 'Kuhl'];

const BASE = [
  // --- Storage & Organisation -------------------------------------------
  ['Household Storage Basket, Woven Jute', 'Keeps the house tidy. Fits shelves, cupboards and under the bed.', 'Storage'],
  ['House Organiser Rack, 4 Tier', 'Four-tier rack for organising the house. Tool-free assembly.', 'Storage'],
  ['Stackable Storage Jar Set of 6', 'Airtight jars for pulses, cereal and spices. Stack without wobbling.', 'Storage'],
  ['Under-Bed Storage Bag, Zippered', 'Slides under any bed frame. Reinforced handles, clear window.', 'Storage'],
  ['Wall Mounted Book Shelf, Walnut Finish', 'Floating book shelf with concealed brackets. Holds 15 kg.', 'Storage'],
  ['Bookshelf Corner Unit, 5 Shelves', 'Corner bookshelf in engineered wood. Anti-tip wall strap included.', 'Storage'],
  ['Shoe Rack, 3 Tier Steel', 'Powder-coated steel rack. Holds twelve pairs.', 'Storage'],
  ['Almirah Organiser Dividers, Set of 4', 'Adjustable dividers for an almirah or cupboard shelf.', 'Storage'],
  ['Wardrobe Hanging Organiser, 6 Pockets', 'Hangs from the wardrobe rail. Breathable fabric.', 'Storage'],
  ['Cupboard Drawer Liner, Non-Slip', 'Washable liner, cuts to size with scissors.', 'Storage'],
  ['Desk Organiser Tray with Pen Holder', 'Keeps the desk clear. Three compartments.', 'Storage'],
  ['Cable Organiser Clips, Pack of 20', 'Self-adhesive clips for routing cables along a desk edge.', 'Storage'],
  ['Collapsible Storage Cube, 33cm', 'Folds flat when not in use. Fits standard cube shelving.', 'Storage'],

  // --- Kitchen -----------------------------------------------------------
  ['Mixer Grinder 750W, 3 Jars', 'Three stainless jars for wet and dry grinding. Overload protection.', 'Kitchen'],
  ['Non-Stick Frying Pan 24cm', 'Even heat, induction base, scratch-resistant coating.', 'Kitchen'],
  ['Pressure Cooker 5 Litre Stainless Steel', 'Induction and gas compatible. Safety valve included.', 'Kitchen'],
  ['Airtight Container Set, 1.5L', 'Leak-proof containers for the kitchen shelf.', 'Kitchen'],
  ['Steel Tiffin Box, 3 Compartment', 'Leak-proof tiffin carrier with a locking clamp.', 'Kitchen'],
  ['Lunch Box with Insulated Bag', 'Two-compartment lunch box with a padded carry bag.', 'Kitchen'],
  ['Chopping Board, Bamboo', 'Knife-friendly bamboo board with a juice groove.', 'Kitchen'],
  ['Spice Rack Carousel, 12 Jars', 'Rotating rack with twelve labelled glass jars.', 'Kitchen'],
  ['Dish Drying Rack with Drainer', 'Rust-proof rack with a removable drip tray.', 'Kitchen'],
  ['Kettle 1.7L, Auto Cut-Off', 'Boils in four minutes. Concealed element.', 'Kitchen'],
  ['Knife Set of 5 with Block', 'Stainless blades, wooden block, honing steel.', 'Kitchen'],

  // --- Bedroom -----------------------------------------------------------
  ['Cotton Bed Sheet Set, King Size', 'Soft cotton bed sheet with two pillow covers.', 'Bedroom'],
  ['Bedsheet Double Bed, 144 TC', 'Fade-resistant bedsheet, machine washable.', 'Bedroom'],
  ['Memory Foam Pillow, Pack of 2', 'Contours to the neck. Removable cover.', 'Bedroom'],
  ['Mattress Protector, Waterproof', 'Fitted protector with a quiet membrane layer.', 'Bedroom'],
  ['Blackout Curtains 7ft, Set of 2', 'Blocks 90% of light. Eyelet top.', 'Bedroom'],
  ['Quilted Comforter, Single', 'Lightweight microfibre fill, all-season weight.', 'Bedroom'],

  // --- Living room & Furniture -------------------------------------------
  ['Three Seater Sofa, Fabric Grey', 'Solid wood frame, high-density foam seats.', 'Furniture'],
  ['Couch Cover Stretchable, 3 Seater', 'Slips over an existing couch. Washable.', 'Furniture'],
  ['Coffee Table, Engineered Wood', 'Low table with a lower storage shelf.', 'Furniture'],
  ['Settee Cushion Set, Pack of 4', 'Cushion covers sized for a settee or armchair.', 'Furniture'],
  ['Folding Study Table', 'Folds flat. Laminated top, steel legs.', 'Furniture'],
  ['TV Unit with Drawers', 'Fits screens up to 55 inches. Cable cut-outs at the rear.', 'Furniture'],

  // --- Cleaning ----------------------------------------------------------
  ['Dustbin 20L with Pedal', 'Pedal-operated dustbin with a removable inner bucket.', 'Cleaning'],
  ['Dust Bin Liner Bags, 30 Pack', 'Tear-resistant liners sized for a 20L dust bin.', 'Cleaning'],
  ['Microfibre Cleaning Cloth, Pack of 12', 'Lint-free cloths for glass and surfaces.', 'Cleaning'],
  ['Floor Mop with Bucket, Spin Type', 'Spin mop with a 360 degree head and a drying basket.', 'Cleaning'],
  ['Toilet Brush with Holder', 'Concealed holder, replaceable head.', 'Cleaning'],
  ['Laundry Basket, Collapsible', 'Folds flat. Mesh sides for airflow.', 'Cleaning'],

  // --- Decor -------------------------------------------------------------
  ['Door Mat, Coir', 'Coarse coir mat for the entrance.', 'Decor'],
  ['Area Rug 5x7 ft, Hand Tufted', 'Dense pile rug with an anti-skid backing.', 'Decor'],
  ['Carpet Runner for Hallway', 'Narrow carpet runner, cut to length.', 'Decor'],
  ['Wall Clock, Silent Sweep', 'No ticking. Glass face, metal rim.', 'Decor'],
  ['Photo Frame Set of 6', 'Mixed sizes with wall-mount and tabletop fittings.', 'Decor'],
  ['Table Lamp with Fabric Shade', 'Warm light, in-line switch.', 'Decor'],

  // --- Bath --------------------------------------------------------------
  ['Bath Towel Set, 500 GSM', 'Two bath towels and two hand towels.', 'Bath'],
  ['Shower Caddy, Rust Proof', 'Hangs over the showerhead. Two tiers.', 'Bath'],
  ['Soap Dispenser, Ceramic', 'Refillable pump dispenser.', 'Bath'],
  ['Bathroom Mat, Anti-Slip', 'Quick-drying mat with a rubberised underside.', 'Bath'],
];

const COLOURS = ['Ivory', 'Charcoal', 'Olive', 'Terracotta', 'Navy', 'Natural'];

function buildRows() {
  const rows = [];
  let n = 0;
  for (const [title, description, category] of BASE) {
    const brand = BRANDS[n % BRANDS.length];
    rows.push({
      title: `${brand} ${title}`,
      description,
      category,
      brand,
      price: Number((199 + ((n * 137) % 4800)).toFixed(2)),
      in_stock: n % 11 !== 0,
      popularity: (n * 37) % 100,
    });
    n += 1;

    // A couple of colour variants each, for volume.
    for (let v = 0; v < 4; v += 1) {
      const colour = COLOURS[(n + v) % COLOURS.length];
      const vbrand = BRANDS[(n + v) % BRANDS.length];
      rows.push({
        title: `${vbrand} ${title} — ${colour}`,
        description,
        category,
        brand: vbrand,
        price: Number((199 + ((n * 211 + v * 59) % 4800)).toFixed(2)),
        in_stock: (n + v) % 9 !== 0,
        popularity: (n * 17 + v * 7) % 100,
      });
      n += 1;
    }
  }
  return rows;
}

async function main() {
  const { database, ...rest } = config.mysql;

  const bootstrap = await mysql.createConnection(rest);
  await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${database}\``);
  await bootstrap.end();

  const conn = await mysql.createConnection(config.mysql);

  await conn.query(`DROP TABLE IF EXISTS products`);
  await conn.query(`
    CREATE TABLE products (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      title       VARCHAR(255) NOT NULL,
      description TEXT,
      category    VARCHAR(64),
      brand       VARCHAR(64),
      price       DECIMAL(10,2),
      in_stock    BOOLEAN DEFAULT TRUE,
      popularity  INT DEFAULT 0
    )
  `);
  // Deliberately no index on title or description: LIKE '%...%' cannot use
  // one anyway, which is the point being made.

  const rows = buildRows();
  const values = rows.map((r) => [
    r.title, r.description, r.category, r.brand, r.price, r.in_stock, r.popularity,
  ]);

  await conn.query(
    `INSERT INTO products (title, description, category, brand, price, in_stock, popularity) VALUES ?`,
    [values]
  );

  const [[{ c }]] = await conn.query(`SELECT COUNT(*) AS c FROM products`);
  console.log(`Seeded ${c} products into ${database}.products`);
  await conn.end();
}

main().catch((e) => {
  console.error('Seed failed:', e.message);
  process.exit(1);
});
