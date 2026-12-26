// ============================================================
// PORTFOLIO DATA — Edit this file to update your website!
// ============================================================
// To add a publication: add an object to the `publications` array
// To add a project/hobby: add an object to `projects` / `hobbies`
// To update your location: edit `currentLocation`
// ============================================================

export interface Education {
  degree: string;
  institution: string;
  year: string;
  advisor?: string;
  advisors?: string[];
  logo: string;
  abbreviation: string; // fallback if image fails
}

export interface Publication {
  title: string;
  authors: string;
  venue: string;
  figure?: {
    src: string;
    thumbnail?: string;
    alt: string;
    source: string;
    sourceUrl?: string;
  };
  demo?: string;
  acceptance?: string;
  award?: string;
  awardLink?: string;
  status: 'published' | 'under_review';
  link?: string;
  // accentColor: string;
}

export interface Experience {
  role: string;
  org: string;
  period: string;
  mentor?: string;
  advisor?: string;
  logo: string;
  logoFit?: 'contain' | 'cover';
  abbreviation: string; // fallback if image fails
  // accentColor: string;
}

export interface Project {
  name: string;
  description: string;
  tags: string[];
  link?: string;
}

export interface Hobby {
  name: string;
  description: string;
  icon: string;
}

export interface CurrentLocation {
  city: string;
  state: string;
  country: string;
  affiliation: string;
  department: string;
  lab: string;
  advisor: string;
  status: string;
  startYear: string;
}

export interface PortfolioGame {
  title: string;
  category: string;
  description: string;
  cover: string;
  url: string;
}

export interface PortfolioData {
  name: string;
  title: string;
  affiliation: string;
  email: string;
  github: string;
  linkedin: string;
  googleScholar: string;
  researchInterests: string[];
  bio: string;
  education: Education[];
  publications: Publication[];
  experience: Experience[];
  games: PortfolioGame[];
  projects: Project[];
  hobbies: Hobby[];
  currentLocation: CurrentLocation;
}

export const portfolio: PortfolioData = {
  games: [{
    title: 'Seoul Blackout',
    category: 'Story-driven FPS',
    description: 'As night-shift signal technician Han Seojin, rescue three people trapped beneath Seoul and escort their bus across the Han River.',
    cover: '/games/seoul-blackout/haejin.webp',
    url: '/games/seoul-blackout/',
  }, {
    title: 'DREAMFALL',
    category: 'First-person puzzle adventure',
    description: 'Walk on walls, turn buildings and step inside postcards to deliver one last letter to a house that no longer exists.',
    cover: '/games/dreamfall/supyeong.webp',
    url: '/games/dreamfall/',
  }, {
    title: 'ONE MORE',
    category: 'Psychological horror · Escape room',
    description: 'Record five minutes of your night shift. Work with your past selves to escape a Korean research facility in 1998.',
    cover: '/games/one-more/cover.webp',
    url: '/games/one-more/',
  }],

  // ── Basic Info ──────────────────────────────────────────────
  name: 'Jae Won Choi',
  title: 'Ph.D. Student in Computer Science',
  affiliation: 'University of Southern California',
  email: 'jwchoi@usc.edu',
  github: 'https://github.com/chjwon',
  linkedin: 'https://www.linkedin.com/in/jae-won-choi/',
  googleScholar: 'https://scholar.google.com/citations?user=4s95lKgAAAAJ&hl=ko',

  bio: 'At USC, I use AI to design protein binders from scratch. My research also explores how AI can help discover new drugs and develop programmable therapeutics.',

  // ── Research Interests ──────────────────────────────────────
  researchInterests: [
    'De Novo Binder Design',
    'AI for Drug Discovery',
    'Programmable Therapeutics',
  ],

  // ── Education ───────────────────────────────────────────────
  education: [
    {
      degree: 'Ph.D. in Computer Science',
      institution: 'University of Southern California',
      year: '2025 – Present',
      advisor: 'Prof. Ruishan Liu',
      logo: '/images/usc-logo.png',
      abbreviation: 'USC',
    },
    {
      degree: 'B.S. in Computer Science',
      institution: 'University of Texas at Dallas',
      year: '2020 – 2025',
      advisors: ['Prof. Yulia Gel', 'Prof. Vincent Ng', 'Prof. Yuzhou Chen'],
      logo: '/images/utd-logo.png',
      abbreviation: 'UTD',
    },
  ],

  // ── Publications ────────────────────────────────────────────
  // status: 'published' | 'under_review'
  publications: [
    {
      title: 'Keep Your Boundaries: From Finite Elements to Simplicial Convolution',
      figure: {
        src: '/figures/boundaries.png',
        alt: 'Finite differences on grid points and finite elements on a triangular mesh.',
        source: 'Fig. 1 · Simplicial Element Network, earlier manuscript',
      },
      authors: 'Choi J., Chen Y., Xia K., Rondon I., Gel Y.',
      venue: 'Transactions on Machine Learning Research (TMLR) 2026',
      status: 'published',
      link: 'https://openreview.net/forum?id=NlA5gRc6f7',
    },
    {
      title: 'MemeInterpret: Towards an All-in-One Dataset for Meme Understanding',
      figure: {
        src: '/figures/memeinterpret.jpg',
        alt: 'A meme about the irony of giving the fear of long words a very long name.',
        source: 'Fig. 1b · MemeInterpret, example from Sharma et al. (2020)',
        sourceUrl: 'https://aclanthology.org/2025.findings-emnlp.871.pdf#page=1',
      },
      authors: 'Park J., Nguyen K., Park J., Kim M., Lee J., Choi J., et al.',
      venue: 'EMNLP 2025 Findings',
      status: 'published',
      link: 'https://aclanthology.org/2025.findings-emnlp.871/', // Add paper URL here
    },
    {
      title: 'SNN-PDE: Learning Dynamic PDEs from Data with Simplicial Neural Networks',
      figure: {
        src: '/figures/snn-pde.png',
        alt: 'Observed and simulated PM₂.₅ in the northeastern US during the June 2023 Quebec fires.',
        source: 'Fig. 3 · SNN-PDE, AAAI 2024',
        sourceUrl: 'https://ojs.aaai.org/index.php/AAAI/article/download/29038/29966#page=6',
      },
      authors: 'Choi J., Chen Y., Lee H., Kim H., Gel Y.',
      venue: 'AAAI 2024',
      acceptance: '23.75%',
      status: 'published',
      link: 'https://ojs.aaai.org/index.php/AAAI/article/view/29038', // Add paper URL here
    },
    {
      title: 'Revisiting Link Prediction with the Dowker Complex',
      figure: {
        src: '/figures/dowker.png',
        alt: 'Two possible 1-nets of a star graph, marking either its center or its leaves.',
        source: 'Fig. 1 · PAKDD 2024, camera-ready manuscript',
      },
      authors: 'Choi J., Chen Y., Frías J., Castillo J., Gel Y.',
      venue: 'PAKDD 2024',
      award: '2024 ASA Student Paper Award',
      awardLink: 'https://community.amstat.org/jointscsg-section/awards/student-paper-competition#:~:text=Jae%20Choi',
      status: 'published',
      link: 'https://link.springer.com/chapter/10.1007/978-981-97-2253-2_33', // Add paper URL here
    },
    {
      title: 'Self-supervised Contrastive Learning for Wildfire Detection',
      figure: {
        src: '/figures/wildfire-full.jpg',
        thumbnail: '/figures/wildfire.jpg',
        alt: 'A Landsat scene, its SIT-FUSE segmentation and the resulting fire labels.',
        source: 'Fig. 1 · Choi et al., wildfire detection preprint',
        sourceUrl: 'https://openreview.net/forum?id=PHntoPlWpV',
      },
      authors: 'Choi J., LaHaye N., Chen Y., Lee H., Gel Y.',
      venue: 'Elsevier Book Chapter / GeoAI 2024',
      status: 'published',
      link: 'https://www.sciencedirect.com/science/chapter/edited-volume/abs/pii/B9780443190773000134', // Add paper URL here
    },

    {
      title: 'PIT-GCL: Protein Interaction using Topological Graph Contrastive Learning',
      figure: {
        src: '/figures/pit-gcl-full.png',
        thumbnail: '/figures/pit-gcl.png',
        alt: 'From a protein C-alpha point cloud to persistence landscapes and a 300-dimensional descriptor.',
        source: 'Fig. 3 · PIT-GCL, arXiv v3',
        sourceUrl: 'https://arxiv.org/pdf/2610.04850v3#page=24',
      },
      authors: 'Choi J., Hong R., Liang A., Wader M., Zeng B., Tang P., Liu L., Liu R.',
      venue: 'arXiv preprint 2610.04850',
      demo: '#pit-gcl',
      status: 'under_review',
      link: 'https://arxiv.org/abs/2610.04850',
    },
  ],

  // ── Experience ──────────────────────────────────────────────
  experience: [
    {
      role: 'JPL Visiting Student Research Program (JVSRP)',
      org: 'NASA Jet Propulsion Laboratory',
      period: 'Aug 2024 – Feb 2025',
      mentor: 'Kyo Lee',
      logo: '/images/nasa-logo.png',
      logoFit: 'cover', // Crop the extra white space around the JPL mark.
      abbreviation: 'NASA',
    },
    {
      role: 'Naval Research Enterprise Internship Program (NREIP)',
      org: 'Naval Postgraduate School',
      period: 'May – Jul 2024',
      advisor: 'Neil C. Rowe',
      logo: '/images/naval-logo.png',
      abbreviation: 'NPS',
    },
    {
      role: 'Undergraduate Research Assistant',
      org: 'UTD — Human Language Technology Research Institute',
      period: 'Sep 2023 – May 2025',
      advisor: 'Vincent Ng',
      logo: '/images/utd-logo.png',
      abbreviation: 'UTD',
    },
    {
      role: 'Analytics Software Engineering Intern',
      org: 'Nasdaq Inc',
      period: 'Jun – Aug 2022',
      logo: '/images/nasdaq-logo.png',
      abbreviation: 'NDAQ',
    },
    {
      role: 'Backend Developer Intern',
      org: 'Quantit Inc',
      period: 'Mar – Jun 2021',
      logo: '/images/quantit-logo.png',
      abbreviation: 'QNTIT',
    },
  ],

  // ── Projects (Others section) ────────────────────────────────
  // Add/remove items freely — the layout auto-adjusts
  projects: [
    {
      name: 'arXiv Paper PDF Renamer',
      description: 'A Chrome extension that automatically renames arXiv paper PDFs to include the title and author information.',
      tags: ['TypeScript', 'Chrome Extension'],
      link: 'https://chromewebstore.google.com/detail/arxiv-paper-pdf-renamer/mjceeaifcoknbgoblkanebjklknnondl',
    },
    // {
    //   name: '[Project 2]',
    //   description: '[Describe what this project does and why you built it]',
    //   tags: ['[Language]', '[Tool]'],
    //   link: '',
    // },

  ],

  // ── Hobbies (Others section) ─────────────────────────────────
  // Add/remove items freely — the layout auto-adjusts
  hobbies: [
    {
      name: 'USC Overwatch Team Varsity',
      description: 'Flex dps player on the Overwatch team at USC, Fall 2025 – Spring 2026. Tank player on the Overwatch team at USC, Fall 2026 – present.',
      icon: '🎮',
    },
    {
      name: 'Badminton',
      description: 'Played badminton since 2017, competing in various local and regional tournaments.',
      icon: '🏸',
    },
    // {
    //   name: '[Hobby 3]',
    //   description: '[Brief description of this hobby]',
    //   icon: '📚',
    // },
  ],

  // ── Where Am I Now ───────────────────────────────────────────
  currentLocation: {
    city: 'Los Angeles',
    state: 'California',
    country: 'USA',
    affiliation: 'University of Southern California',
    department: 'Department of Computer Science',
    lab: 'Laboratory for Machine Learning, Health and Biomedicine',
    advisor: 'Prof. Ruishan Liu',
    status: 'Ph.D. Student (Year 2)',
    startYear: '2025',
  },
};
