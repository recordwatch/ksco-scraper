import axios from 'axios';
import * as cheerio from 'cheerio';

// WA Department of Corrections "Incarcerated Search". It lists people in state
// prison now, with DOC number, name, age, location and housing unit.
//
// What the page does (checked in a browser 2026-12-25):
// - Last and first name are "contains" searches: SMITH also returns
//   BOOHER-SMITH and JACKSON-SMITH, so names are compared exactly afterwards.
// - At most 100 rows come back and there is no next page. A full 100 means
//   the list may be cut off, so the caller must not treat it as complete.
// - No results: the search form is there and there is no table.
// - Intake units: men "Washington Corrections Center - RC" (housing R1-… to
//   R5-…, sometimes N/A), women "Washington Corrections Center for Women -
//   Receiving".
const SEARCH_URL = 'https://doc.wa.gov/records/incarcerated-data-search/incarcerated-search';
const FORM_ID = 'views-exposed-form-incarcerated-search-block-1';
const EXPECTED_HEADERS = ['DOC Number', 'Name', 'Age', 'Location', 'Housing Assignment'];
export const ROW_CAP = 100;

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.5'
};

// Parses one search results page. Throws on anything that isn't the search
// page (error page, site rebuild, changed columns), so a broken page is never
// read as "no one found".
export function parseSearchPage(html) {
  const $ = cheerio.load(html);
  if ($(`form#${FORM_ID}`).length === 0) throw new Error('not the DOC search page (search form missing)');

  const table = $('table');
  if (table.length === 0) return [];
  if (table.length > 1) throw new Error(`expected one results table, found ${table.length}`);

  const headers = table.find('thead th').map((_, th) => $(th).text().trim()).get();
  if (headers.join('|') !== EXPECTED_HEADERS.join('|')) {
    throw new Error(`unexpected columns: ${headers.join(', ')}`);
  }

  // The name cell holds an external-link icon whose <title> reads
  // "(link is external)"; drop it before reading the text.
  table.find('svg').remove();
  return table.find('tbody tr').map((_, tr) => {
    const cells = $(tr).find('td').map((__, td) => $(td).text().replace(/\s+/g, ' ').trim()).get();
    return {
      docNumber: cells[0] || '',
      name: cells[1] || '',
      age: cells[2] || '',
      location: cells[3] || '',
      housing: cells[4] || '',
    };
  }).get();
}

export async function searchDOC(last, first) {
  const params = { field_doc_number_value: '', field_first_name_value: first, field_last_name_value: last };
  const response = await axios.get(SEARCH_URL, { params, headers: HEADERS, timeout: 30_000 });
  return parseSearchPage(response.data);
}

const SUFFIXES = new Set(['JR', 'SR', 'II', 'III', 'IV', 'V']);

// "MILLER JR., JOHN M" -> { last: 'MILLER', first: 'JOHN', middle: 'M' }.
// Same shape for the county's names ("WARD, JEFFERY A") and DOC's.
// Returns null when there is no "LAST, FIRST".
export function splitName(full) {
  if (typeof full !== 'string') return null;
  const comma = full.indexOf(',');
  if (comma < 0) return null;
  const words = s => s.toUpperCase().replace(/\./g, '').split(/\s+/).filter(w => w && !SUFFIXES.has(w));
  const last = words(full.slice(0, comma)).join(' ');
  const [first = '', middle = ''] = words(full.slice(comma + 1));
  if (!last || !first) return null;
  return { last, first, middle };
}

export function isIntake(location) {
  return /- RC$/i.test(location.trim()) || /RECEIVING/i.test(location);
}

// Decides what a DOC search says about one released person.
//   person: { name, age, yearsSinceBooking }  (age as the county gave it)
//   rows:   parsed DOC rows for that last + first name
// Results:
//   match      exactly one DOC row with the same name and a fitting age, at intake
//   not_intake exactly one such row, somewhere other than intake (not claimed)
//   ambiguous  more than one such row
//   none       no such row
//   truncated  DOC returned its 100-row cap, so the list may be incomplete
//   no_age / bad_name  the county record can't be matched safely
export function judge(person, rows) {
  const name = splitName(person.name);
  if (!name) return { result: 'bad_name' };
  const age = /^\d+$/.test(String(person.age ?? '')) ? Number(person.age) : null;
  if (age == null) return { result: 'no_age' };
  if (rows.length >= ROW_CAP) return { result: 'truncated', rows: rows.length };

  // The county's age is from booking; DOC's is today's. Allow one year either
  // way plus a year for every full year since booking.
  const maxAge = age + 1 + Math.floor(person.yearsSinceBooking || 0);
  const candidates = rows.filter(r => {
    const n = splitName(r.name);
    if (!n || n.last !== name.last || n.first !== name.first) return false;
    if (n.middle && name.middle && n.middle[0] !== name.middle[0]) return false;
    if (!/^\d+$/.test(r.age)) return false;
    const docAge = Number(r.age);
    return docAge >= age - 1 && docAge <= maxAge;
  });

  if (candidates.length === 0) return { result: 'none' };
  if (candidates.length > 1) return { result: 'ambiguous', candidates: candidates.length };
  const [c] = candidates;
  const found = { docNumber: c.docNumber, name: c.name, age: c.age, location: c.location, housing: c.housing };
  return isIntake(c.location) ? { result: 'match', match: found } : { result: 'not_intake' };
}
