const CATEGORIES = [
  "Books",
  "Study Notes",
  "Past Papers",
  "Calculators",
  "Study Equipment",
  "Other Academic Resources"
];

const LEGACY_CATEGORIES = ["Notes", "Electronics", "Lab Equipment", "Stationery", "Other"];
const FILTER_CATEGORIES = [...CATEGORIES, ...LEGACY_CATEGORIES];

module.exports = { CATEGORIES, LEGACY_CATEGORIES, FILTER_CATEGORIES };
