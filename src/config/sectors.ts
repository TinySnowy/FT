// Sector configuration. Adding a sector = adding one entry here: the pipeline picks up
// its sources, the classifier learns its scope, and the dashboard adds a filter for it.

export type Company = { name: string; ticker: string; country: string };

export type Sector = {
  id: string;
  name: string;
  scope: string; // tells the classifier what belongs here
  arxiv: string[]; // arXiv categories collected as signals
  researchCats: string[]; // broader arXiv categories used when counting research momentum
  github: string[]; // GitHub search terms for fast-rising repos
  hn: string[]; // Hacker News search terms
  rss: { name: string; url: string }[]; // trade publications and technical blogs
  clinicalTrials?: string; // ClinicalTrials.gov query
  appStoreCountries?: string[]; // Apple top-free charts to scan for new entrants
  huggingFace?: boolean; // trending models on Hugging Face
  companies: Company[]; // coverage universe the classifier may link to
};

export const SECTORS: Sector[] = [
  {
    id: "semis",
    name: "Semiconductors & AI Compute",
    scope: "Chip design, foundry and packaging, memory (HBM, DRAM, NAND), AI accelerators, interconnect and photonics, data-centre hardware, model efficiency that changes compute demand.",
    arxiv: ["cs.AR", "cs.ET", "cs.DC"],
    researchCats: ["cs.AR", "cs.ET", "cs.DC", "cs.LG", "cs.PF", "cs.OS", "eess.SP", "physics.app-ph", "cond-mat.mtrl-sci"],
    github: ["llm inference", "gpu kernel"],
    huggingFace: true,
    hn: ["chip", "HBM", "inference"],
    rss: [
      { name: "Semiconductor Engineering", url: "https://semiengineering.com/feed/" },
      { name: "IEEE Spectrum · Semiconductors", url: "https://spectrum.ieee.org/feeds/topic/semiconductors.rss" },
      { name: "EE Times", url: "https://www.eetimes.com/feed/" },
      { name: "ServeTheHome", url: "https://www.servethehome.com/feed/" },
      { name: "TheElec (Korea)", url: "https://www.thelec.net/rss/allArticle.xml" },
      { name: "DIGITIMES (Taiwan)", url: "https://www.digitimes.com/rss/daily.xml" },
      { name: "NVIDIA Developer Blog", url: "https://developer.nvidia.com/blog/feed/" },
      { name: "Google Research Blog", url: "https://research.google/blog/rss/" },
    ],
    companies: [
      { name: "TSMC", ticker: "2330.TW", country: "Taiwan" },
      { name: "Samsung Electronics", ticker: "005930.KS", country: "Korea" },
      { name: "SK Hynix", ticker: "000660.KS", country: "Korea" },
      { name: "MediaTek", ticker: "2454.TW", country: "Taiwan" },
      { name: "ASE Technology", ticker: "3711.TW", country: "Taiwan" },
      { name: "Hon Hai (Foxconn)", ticker: "2317.TW", country: "Taiwan" },
      { name: "Quanta Computer", ticker: "2382.TW", country: "Taiwan" },
      { name: "SMIC", ticker: "0981.HK", country: "China" },
      { name: "NVIDIA", ticker: "NVDA", country: "US" },
      { name: "ASML", ticker: "ASML", country: "Netherlands" },
      { name: "Micron", ticker: "MU", country: "US" },
    ],
  },
  {
    id: "energy",
    name: "Energy Transition",
    scope: "Batteries and battery materials, solar and wind, grid and storage, EVs and charging, hydrogen, nuclear (incl. SMRs), power demand from data centres.",
    arxiv: ["physics.app-ph", "eess.SY", "cond-mat.mtrl-sci"],
    researchCats: ["physics.app-ph", "eess.SY", "cond-mat.mtrl-sci", "physics.chem-ph", "cond-mat.str-el", "physics.ins-det", "math.OC"],
    github: ["battery", "energy grid"],
    hn: ["battery", "solar", "nuclear reactor"],
    rss: [
      { name: "Energy-Storage.news", url: "https://www.energy-storage.news/feed/" },
      { name: "pv magazine", url: "https://www.pv-magazine.com/feed/" },
      { name: "Canary Media", url: "https://www.canarymedia.com/rss.rss" },
      { name: "IEEE Spectrum · Energy", url: "https://spectrum.ieee.org/feeds/topic/energy.rss" },
      { name: "Utility Dive", url: "https://www.utilitydive.com/feeds/news/" },
      { name: "Electrek", url: "https://electrek.co/feed/" },
      { name: "CnEVPost (China)", url: "https://cnevpost.com/feed/" },
      { name: "electrive", url: "https://www.electrive.com/feed/" },
    ],
    companies: [
      { name: "CATL", ticker: "300750.SZ", country: "China" },
      { name: "BYD", ticker: "1211.HK", country: "China" },
      { name: "LG Energy Solution", ticker: "373220.KS", country: "Korea" },
      { name: "Samsung SDI", ticker: "006400.KS", country: "Korea" },
      { name: "LONGi Green Energy", ticker: "601012.SS", country: "China" },
      { name: "Reliance Industries", ticker: "RELIANCE.NS", country: "India" },
      { name: "Tata Power", ticker: "TATAPOWER.NS", country: "India" },
      { name: "WEG", ticker: "WEGE3.SA", country: "Brazil" },
      { name: "Delta Electronics", ticker: "2308.TW", country: "Taiwan" },
      { name: "Tesla", ticker: "TSLA", country: "US" },
    ],
  },
  {
    id: "health",
    name: "Biotech & Healthcare",
    scope: "Drug modalities (GLP-1, gene editing, cell therapy, ADCs), diagnostics, medtech devices, AI in drug discovery, CDMO and biosimilars.",
    arxiv: ["q-bio.BM", "q-bio.QM"],
    researchCats: ["q-bio.BM", "q-bio.QM", "q-bio.GN", "q-bio.MN", "q-bio.TO", "physics.med-ph", "cs.LG", "stat.AP"],
    github: ["protein", "bioinformatics"],
    hn: ["drug", "gene therapy", "biotech"],
    rss: [
      { name: "BioPharma Dive", url: "https://www.biopharmadive.com/feeds/news/" },
      { name: "MedTech Dive", url: "https://www.medtechdive.com/feeds/news/" },
      { name: "Labiotech", url: "https://www.labiotech.eu/feed/" },
      { name: "IEEE Spectrum · Biomedical", url: "https://spectrum.ieee.org/feeds/topic/biomedical.rss" },
    ],
    clinicalTrials: "GLP-1 OR gene editing OR CRISPR OR CAR-T OR antibody-drug conjugate OR in vivo",
    companies: [
      { name: "WuXi AppTec", ticker: "603259.SS", country: "China" },
      { name: "WuXi Biologics", ticker: "2269.HK", country: "China" },
      { name: "Samsung Biologics", ticker: "207940.KS", country: "Korea" },
      { name: "Celltrion", ticker: "068270.KS", country: "Korea" },
      { name: "Sun Pharma", ticker: "SUNPHARMA.NS", country: "India" },
      { name: "Dr. Reddy's", ticker: "DRREDDY.NS", country: "India" },
      { name: "BeiGene", ticker: "6160.HK", country: "China" },
      { name: "Hengrui Medicine", ticker: "600276.SS", country: "China" },
      { name: "Novo Nordisk", ticker: "NVO", country: "Denmark" },
      { name: "Eli Lilly", ticker: "LLY", country: "US" },
    ],
  },
  {
    id: "robotics",
    name: "Robotics & Automation",
    scope: "Industrial and humanoid robots, robot foundation models, motion components (actuators, reducers, sensors), factory automation, autonomous vehicles and drones.",
    arxiv: ["cs.RO"],
    researchCats: ["cs.RO", "cs.CV", "cs.LG", "cs.AI", "eess.SY"],
    github: ["robotics", "robot learning"],
    hn: ["robot", "humanoid", "autonomous"],
    rss: [
      { name: "IEEE Spectrum · Robotics", url: "https://spectrum.ieee.org/feeds/topic/robotics.rss" },
      { name: "Manufacturing Dive", url: "https://www.manufacturingdive.com/feeds/news/" },
    ],
    companies: [
      { name: "Hyundai Motor (Boston Dynamics)", ticker: "005380.KS", country: "Korea" },
      { name: "Doosan Robotics", ticker: "454910.KS", country: "Korea" },
      { name: "Hiwin Technologies", ticker: "2049.TW", country: "Taiwan" },
      { name: "Inovance Technology", ticker: "300124.SZ", country: "China" },
      { name: "UBTech Robotics", ticker: "9880.HK", country: "China" },
      { name: "Xiaomi", ticker: "1810.HK", country: "China" },
      { name: "Larsen & Toubro", ticker: "LT.NS", country: "India" },
      { name: "Fanuc", ticker: "6954.T", country: "Japan" },
      { name: "ABB", ticker: "ABBN.SW", country: "Switzerland" },
    ],
  },
  {
    id: "consumer",
    name: "Consumer, Internet & Fintech",
    scope: "New consumer behaviours and products, retail and e-commerce models, food and beverage trends, beauty, digital platforms, AI consumer apps, payments and fintech, especially in emerging markets.",
    arxiv: [],
    researchCats: ["cs.HC", "cs.CY", "cs.IR", "cs.CL", "cs.AI", "cs.SI", "econ.GN", "q-fin.GN"],
    github: ["ai agent app"],
    hn: ["consumer app", "e-commerce"],
    rss: [
      { name: "Product Hunt", url: "https://www.producthunt.com/feed" },
      { name: "Retail Dive", url: "https://www.retaildive.com/feeds/news/" },
      { name: "Food Dive", url: "https://www.fooddive.com/feeds/news/" },
      { name: "Modern Retail", url: "https://www.modernretail.co/feed/" },
      { name: "Glossy", url: "https://www.glossy.co/feed/" },
      { name: "Inc42 (India)", url: "https://inc42.com/feed/" },
      { name: "MediaNama (India)", url: "https://www.medianama.com/feed/" },
      { name: "TechNode (China)", url: "https://technode.com/feed/" },
      { name: "Pandaily (China)", url: "https://pandaily.com/feed/" },
      { name: "Rest of World", url: "https://restofworld.org/feed/latest" },
      { name: "LatamList (LatAm)", url: "https://latamlist.com/feed/" },
    ],
    appStoreCountries: ["in", "br", "id", "kr"],
    companies: [
      { name: "Tencent", ticker: "0700.HK", country: "China" },
      { name: "Alibaba", ticker: "9988.HK", country: "China" },
      { name: "PDD Holdings", ticker: "PDD", country: "China" },
      { name: "Meituan", ticker: "3690.HK", country: "China" },
      { name: "MercadoLibre", ticker: "MELI", country: "Brazil" },
      { name: "Sea Ltd", ticker: "SE", country: "Singapore" },
      { name: "Zomato (Eternal)", ticker: "ETERNAL.NS", country: "India" },
      { name: "Naver", ticker: "035420.KS", country: "Korea" },
      { name: "Amorepacific", ticker: "090430.KS", country: "Korea" },
      { name: "Pop Mart", ticker: "9992.HK", country: "China" },
    ],
  },
];

export const SOURCE_TYPES = {
  research: "Research papers",
  developer: "Developer adoption",
  trade: "Trade press & technical blogs",
  clinical: "Clinical trials",
  community: "Tech community",
  consumer: "Consumer launches",
} as const;
export type SourceType = keyof typeof SOURCE_TYPES;
