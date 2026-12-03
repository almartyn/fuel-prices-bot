import { getText } from '../utils/http.js';

/** @import { RawPrice, Source } from '../types.js' */

const PAGE_URL = 'https://wog.ua/ua/fuels/';

/** @type {Source} */
export default {
  id: 'wog',
  name: 'WOG',
  url: PAGE_URL,
  async fetchPrices({ http }) {
    return parse(await getText(PAGE_URL, http));
  },
};

/**
 * The fuel page embeds `__NEXT_DATA__` with a `block.fuels_fuels` block.
 * Its items have `{ type: "95", brand?: "Mustang Євро5-Е10", price: 8690 }`, price in kopecks.
 *
 * @param {string} html
 * @returns {RawPrice[]}
 */
export function parse(html) {
  const script = /<script\b[^>]*\sid\s*=\s*(["'])__NEXT_DATA__\1[^>]*>([\s\S]*?)<\/script\s*>/i.exec(html);
  if (!script) throw new Error('__NEXT_DATA__ script not found in the fuel page');

  let body;
  try {
    body = JSON.parse(script[2]);
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error(`__NEXT_DATA__ is not valid JSON: ${error.message}`, { cause: error });
    throw error;
  }

  const elements = body?.props?.pageProps?.initialReduxState?.pageReducer?.elements;
  if (!Array.isArray(elements)) throw new Error('__NEXT_DATA__: pageReducer.elements is missing');
  const blocks = elements.filter((element) => element?.block?.i_am_page_element === 'block.fuels_fuels');
  if (blocks.length !== 1) throw new Error('__NEXT_DATA__: expected exactly one block.fuels_fuels');

  const items = blocks[0].block.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('block.fuels_fuels.items is missing or empty');
  }
  return items.map((item, index) => {
    const { type, brand, price } = item ?? {};
    if (typeof type !== 'string' || !type.trim() || !Number.isSafeInteger(price) || price <= 0) {
      throw new Error(`block.fuels_fuels.items[${index}] has no type or positive integer price: ${JSON.stringify(item)}`);
    }
    if (brand !== undefined && (typeof brand !== 'string' || !brand.trim())) {
      throw new Error(`block.fuels_fuels.items[${index}] has an invalid brand: ${JSON.stringify(item)}`);
    }
    const rawName = brand === undefined ? type.trim() : `${type.trim()} ${brand.trim()}`;
    return { rawName, price: price / 100 };
  });
}
