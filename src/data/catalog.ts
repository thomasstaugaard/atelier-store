/**
 * Static page content — the editorial furniture of the storefront.
 *
 * Products, categories and stock now live in Postgres; read them through
 * `src/db/queries/catalog.ts`. What is left here is copy and art direction
 * that nobody merchandises from a database: the hero, the featured
 * collections, the atelier story and the service promises. Move a block out
 * of this file the day someone other than a developer needs to edit it.
 *
 * Photography: Unsplash (https://unsplash.com/license — free to use, no
 * attribution required). Every frame was reviewed to exclude visible
 * third-party trademarks; keep that check in mind when swapping images in.
 */

export type MarketingImage = {
  src: string;
  /** Describes the subject, not the photo: this is what a screen reader reads. */
  alt: string;
};

export type Collection = {
  id: string;
  slug: string;
  title: string;
  caption: string;
  image: MarketingImage;
};

/**
 * Unsplash crops to an exact ratio server-side, so frames never letterbox.
 *
 * `crop` picks WHICH region survives that crop. The default is the centre,
 * which is right for a source already near the target ratio, and wrong for a
 * tall frame squeezed into a wide one: the centre band of a standing figure is
 * its torso, so the head is cut off. `faces,entropy` keeps any detected face
 * and otherwise falls back to the busiest region. Pass it whenever the source
 * and the frame disagree about orientation.
 */
function photo(
  id: string,
  width: number,
  height: number,
  crop?: string,
): string {
  const region = crop ? `&crop=${crop}` : "";
  return `https://images.unsplash.com/photo-${id}?auto=format&fit=crop${region}&w=${width}&h=${height}&q=80`;
}

/** 3:4 portrait — the retail standard for collection imagery. */
const portrait = (id: string) => photo(id, 1400, 1867);

export const hero = {
  eyebrow: "Autumn Winter 2026",
  title: "The Atelier Collection",
  body: "Tailoring cut for the city, in wool, cashmere and brushed mohair. Photographed in Milan.",
  image: {
    // A 2:3 portrait source in a landscape frame: without `faces,entropy` the
    // centre crop takes a band across her waist and the head is gone.
    src: photo("1539109136881-3be0616acf4b", 2000, 1200, "faces,entropy"),
    alt: "Model in a pale blue tailored overcoat and headscarf in front of the Duomo in Milan.",
  },
};

export const collections: Collection[] = [
  {
    id: "c1",
    slug: "outerwear",
    title: "The Outerwear Edit",
    caption: "Checked wool, oversized lapels",
    image: {
      src: portrait("1485968579580-b6d095142e6e"),
      alt: "Model in a dark green checked wool coat on a city street.",
    },
  },
  {
    id: "c2",
    slug: "essentials",
    title: "Wardrobe Essentials",
    caption: "Pieces that carry the season",
    image: {
      src: portrait("1490481651871-ab68de25d43d"),
      alt: "A rail of neutral-toned garments on wooden hangers.",
    },
  },
  {
    id: "c3",
    slug: "leisure",
    title: "Leisure",
    caption: "Relaxed volumes, soft cotton",
    image: {
      src: portrait("1515886657613-9f3515b0c78f"),
      alt: "Model in a bright yellow hooded sweatshirt and matching track trousers.",
    },
  },
];

export const editorial = {
  eyebrow: "Inside the atelier",
  title: "Cut, pressed, finished by hand",
  body: "Every coat passes through eleven pairs of hands before it leaves the workroom. The checked wool is woven on a narrow loom in Biella, rested for six weeks, then cut in single plies so the pattern matches across every seam.",
  cta: { label: "Read the story", href: "/stories/atelier" },
  image: {
    src: photo("1483985988355-763728e1935b", 1400, 1000),
    alt: "Model in a burgundy wool coat and sunglasses, carrying shopping bags in bright sunlight.",
  },
};

export const services = [
  {
    title: "Complimentary delivery",
    body: "On every order, with signature on arrival.",
  },
  {
    title: "Gift packaging",
    body: "Boxed in cotton twill and ribbon at no charge.",
  },
  { title: "30-day returns", body: "Collection arranged from your address." },
  {
    title: "Client advisor",
    body: "Styling and sizing, by appointment or online.",
  },
];
