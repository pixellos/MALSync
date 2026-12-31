import { getOverview } from '../_provider/metaDataFactory';

const quicklinkPages = require('./quicklinks.json') as QuicklinkObject[];

type QuicklinkGroup = 'home' | 'search' | 'link';

export interface QuicklinkObjectSearch {
  anime: string | null;
  manga: string | null;
}

interface QuicklinkObject {
  key: string;
  name: string;
  domain: string;
  database: string | null;
  search: QuicklinkObjectSearch;
}

interface Links {
  name: string;
  url: string;
  fn?: (searchTerm: string) => string;
}

export interface Quicklink {
  name: string;
  domain: string;
  group: QuicklinkGroup;
  links: Links[];
}

export function titleSearch(url, title, id) {
  return searchSyntax(
    url
      .replace('{searchtermPlus}', '{searchterm(+)}')
      .replace('{searchtermMinus}', '{searchterm(-)}')
      .replace('{searchtermUnderscore}', '{searchterm(_)}')
      .replace('{searchtermRaw}', '{searchterm[noEncode,noLowercase]}')
      .replace('{cacheId}', id),
    title,
  );
}

type option = 'noEncode' | 'noSpecial' | 'noLowercase' | 'specialReplace';

// Some search engines (e.g. Crunchyroll) return no results for long,
// punctuation-heavy titles. Keep the first few words of the title as the
// search term; they are usually enough to find the closest match.
const MAX_SEARCH_WORDS = 5;

export function sanitizeSearchTerm(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

  return words.slice(0, MAX_SEARCH_WORDS).join(' ');
}

/**
 * @example
 * Simple usage:
 *  {searchterm} => 'no%20game%20no%20life'
 *  {searchtermPlus} => 'no+game+no+life'
 *  {searchtermMinus} => 'no-game-no-life'
 *  {searchtermUnderscore} => 'no_game_no_life'
 *  {searchtermRaw} => 'no game no life'
 *  {cacheId} => '143'
 *
 * Advanced usage:
 *  {searchterm(<whitespaceReplacement>)[<options>]}
 *  Options:
 *    noEncode -> Dont encode characters
 *    noSpecial -> Remove special characters
 *    specialReplace -> Replace special characters with a <whitespaceReplacement>
 *    noLowercase -> Dont lowercase everything
 *
 * The search term is sanitized before substitution: punctuation is replaced
 * with spaces, whitespace is collapsed and only the first 5 words are kept,
 * because some search engines return no results for long, punctuation-heavy
 * titles.
 */
export function searchSyntax(url, title) {
  let resTitle = title.replace(/^\[l\]/i, '').trim();
  let options: option[] = [];

  const found = url.match(/{searchterm(\(.\))?(\[[^[\]]*\])?}/);

  if (!found) return url;

  const [res, space, tempOptions] = found;

  if (tempOptions) {
    options = tempOptions.substring(1, tempOptions.length - 1).split(',');
  }

  if (!options.includes('noSpecial') && !options.includes('specialReplace')) {
    resTitle = sanitizeSearchTerm(resTitle);
  }

  if (!options.includes('noLowercase')) {
    resTitle = resTitle.toLowerCase();
  }

  if (options.includes('noSpecial')) {
    resTitle = resTitle
      .replace(/[^a-zA-Z\d ]/g, '')
      .replace(/ +/g, ' ')
      .trim();
  } else if (options.includes('specialReplace')) {
    resTitle = resTitle
      .replace(/[^a-zA-Z\d ]/g, ' ')
      .replace(/ +/g, ' ')
      .trim();
  }

  if (!options.includes('noEncode')) {
    resTitle = encodeURIComponent(resTitle);
  } else {
    resTitle = resTitle.replace(/\//g, ' ');
  }

  if (space) {
    resTitle = resTitle.replace(/(%20| )/g, space[1]);
  }

  return url.replace(res, resTitle);
}

async function fillFromApi(combined, type, id) {
  const mal = await getMalToKissApi(type, id);

  return combined.map(el => {
    if (el.database && mal[el.database]) {
      el.databaseLinks = mal[el.database];
    }
    return el;
  });
}

function simplifyObject(combined, type, title, id, alternativeTitles?: string[]): Quicklink[] {
  return combined
    .filter(el => (el.search && el.search[type]) || el.databaseLinks)
    .map(el => {
      const links: Links[] = [];
      let quickGroup: QuicklinkGroup;

      if (el.databaseLinks) {
        quickGroup = 'link';
        Object.values(el.databaseLinks).forEach((db: any) => {
          links.push({
            name: db.title,
            url: db.url,
          });
        });
      } else if (el.search[type] === 'home') {
        quickGroup = 'home';
        links.push({
          name: 'Homepage',
          url: el.domain,
        });
      } else {
        quickGroup = 'search';
        // One search link per unique, non-empty title (main title first)
        const titles = [...new Set([title, ...(alternativeTitles || [])])].filter(
          t => t && t.trim(),
        );
        titles.forEach((searchTitle, index) => {
          links.push({
            name: index === 0 ? 'Quicksearch' : `Quicksearch (${searchTitle})`,
            url: titleSearch(el.search[type], searchTitle, id),
            fn: searchTerm => titleSearch(el.search[type], searchTerm, id),
          });
        });
      }

      return {
        name: el.name,
        domain: el.domain,
        group: quickGroup,
        links,
      };
    });
}

export async function getMalToKissApi(type, id) {
  const url = `https://api.malsync.moe/mal/${type}/${id}`;
  return api.request.xhr('GET', url).then(async response => {
    con.log('malSync response', response);
    if (response.status === 400) {
      return {};
    }
    if (response.status === 200) {
      const data = JSON.parse(response.responseText);
      if (data && data.Sites) return data.Sites;
      return {};
    }
    throw new Error('malsync offline');
  });
}

let tempQuicklinks = null as QuicklinkObject[] | null;
export function getQuicklinks(): QuicklinkObject[] {
  if (tempQuicklinks) return tempQuicklinks;

  const quicklinkChibi: QuicklinkObject[] = Object.values(api.settings.getStaticChibi()).map(el => {
    return {
      key: el.key,
      name: el.name,
      domain: typeof el.domain === 'string' ? el.domain : el.domain[0],
      database: el.database || null,
      search:
        typeof el.search === 'object'
          ? el.search
          : {
              anime: el.type === 'anime' ? el.search || 'home' : null,
              manga: el.type === 'manga' ? el.search || 'home' : null,
            },
    };
  });

  // **Solves a duplication issue when searching for quicklinks, caused by having 2 instances of the same name**
  // If a chibi quicklink has the same name as a page quicklink, it will overwrite it
  // This is done to ensure that chibi quicklinks are always preferred over pages quicklinks
  // This is because chibi quicklinks are more up-to-date and maintained
  const combined = new Map<string, QuicklinkObject>();
  quicklinkPages.forEach(p => combined.set(p.name, p));
  quicklinkChibi.forEach(c => combined.set(c.name, c));

  tempQuicklinks = Array.from(combined.values());
  return tempQuicklinks;
}

export function combinedLinks() {
  const links = api.settings.get('quicklinks');
  const comb = links.map(el => optionToCombined(el)).filter(el => el);
  return JSON.parse(JSON.stringify(comb));
}

export function optionToCombined(link) {
  if (!link) return null;
  if (link.custom) return link;
  return getQuicklinks().find(el => el.name === link);
}

export async function activeLinks(
  type: 'anime' | 'manga',
  id: any,
  searchterm: string,
  alternativeTitles?: string[],
): Promise<Quicklink[]> {
  let combined = combinedLinks();

  if (id) {
    try {
      combined = await fillFromApi(combined, type, id);
    } catch (e) {
      con.m('API Problem').error(e);
    }
  }

  return simplifyObject(combined, type, searchterm, id, alternativeTitles);
}

/**
 * Fetches alternative titles for a provider page, used to offer
 * alternative-title search links on provider detail pages.
 * Returns an empty array when no alternative titles are available.
 */
export async function getAlternativeTitles(
  url: string,
  type: 'anime' | 'manga',
  syncMode: string,
): Promise<string[]> {
  try {
    const overview = await getOverview(url, type, syncMode).init();
    return overview.getMeta().alternativeTitle || [];
  } catch (e) {
    con.m('Alt Titles').error(e);
    return [];
  }
}

export function removeOptionKey(options, key) {
  if (!key) return options;
  return options.filter(el => {
    if (!el || el === key || (typeof el === 'object' && el.name === key)) return false;
    return true;
  });
}

export function removeFromOptions(key) {
  const options = api.settings.get('quicklinks');
  api.settings.set('quicklinks', removeOptionKey(options, key));
}

export function getPages() {
  return quicklinkPages;
}

export function getAllPages() {
  return getQuicklinks();
}
