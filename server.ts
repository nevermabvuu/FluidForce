import * as express from 'express';
import * as path from 'path';
import * as fs from 'fs';
import { Pump, CurvePoint } from './src/types';

// Let's implement the backend math directly in the server to minimize imports
function fitQuadratic(points: [CurvePoint, CurvePoint, CurvePoint]): [number, number, number] {
  let [p1, p2, p3] = points;
  let x1 = p1.flow, y1 = p1.value;
  let x2 = p2.flow, y2 = p2.value;
  let x3 = p3.flow, y3 = p3.value;

  // Tiny jitter to avoid division-by-zero
  if (Math.abs(x1 - x2) < 0.01) x2 += 0.1;
  if (Math.abs(x2 - x3) < 0.01) x3 += 0.2;
  if (Math.abs(x1 - x3) < 0.01) x3 += 0.3;

  const d1 = (x1 - x2) * (x1 - x3);
  const d2 = (x2 - x1) * (x2 - x3);
  const d3 = (x3 - x1) * (x3 - x2);

  if (Math.abs(d1) < 1e-9 || Math.abs(d2) < 1e-9 || Math.abs(d3) < 1e-9) {
    return [0, 0, (y1 + y2 + y3) / 3];
  }

  const a = y1 / d1 + y2 / d2 + y3 / d3;
  const b = -((y1 * (x2 + x3)) / d1 + (y2 * (x1 + x3)) / d2 + (y3 * (x1 + x2)) / d3);
  const c = (y1 * x2 * x3) / d1 + (y2 * x1 * x3) / d2 + (y3 * x1 * x2) / d3;

  return [
    parseFloat(a.toFixed(8)),
    parseFloat(b.toFixed(6)),
    parseFloat(c.toFixed(4)),
  ];
}

const DEFAULT_PUMPS: Pump[] = [
  {
    id: 'warman-4-3-cah',
    model: 'Warman 4/3 C-AH',
    manufacturer: 'Warman',
    category: 'Slurry',
    impellerDiameter: 245,
    speed: 1200,
    material: 'Ultrachrome A05 (High Chrome)',
    minFlow: 20,
    maxFlow: 120,
    headPoints: [
      { flow: 0, value: 32 },
      { flow: 70, value: 25 },
      { flow: 120, value: 12 }
    ],
    effPoints: [
      { flow: 0, value: 0 },
      { flow: 70, value: 68 },
      { flow: 120, value: 45 }
    ],
    pwrPoints: [
      { flow: 0, value: 5.2 },
      { flow: 70, value: 11.5 },
      { flow: 120, value: 14.8 }
    ],
    npshPoints: [
      { flow: 20, value: 1.5 },
      { flow: 70, value: 3.2 },
      { flow: 120, value: 6.5 }
    ],
    coeffHead: [0, 0, 0],
    coeffEff: [0, 0, 0],
    coeffPwr: [0, 0, 0],
    coeffNpsh: [0, 0, 0]
  },
  {
    id: 'warman-8-6-eah',
    model: 'Warman 8/6 E-AH',
    manufacturer: 'Warman',
    category: 'Slurry',
    impellerDiameter: 457,
    speed: 900,
    material: 'Natural Rubber R55',
    minFlow: 100,
    maxFlow: 550,
    headPoints: [
      { flow: 0, value: 45 },
      { flow: 350, value: 36 },
      { flow: 550, value: 18 }
    ],
    effPoints: [
      { flow: 0, value: 0 },
      { flow: 350, value: 74 },
      { flow: 550, value: 50 }
    ],
    pwrPoints: [
      { flow: 0, value: 24.5 },
      { flow: 350, value: 65.0 },
      { flow: 550, value: 88.0 }
    ],
    npshPoints: [
      { flow: 100, value: 2.2 },
      { flow: 350, value: 4.8 },
      { flow: 550, value: 9.5 }
    ],
    coeffHead: [0, 0, 0],
    coeffEff: [0, 0, 0],
    coeffPwr: [0, 0, 0],
    coeffNpsh: [0, 0, 0]
  },
  {
    id: 'sulzer-app-44',
    model: 'Sulzer APP 44-250',
    manufacturer: 'Sulzer',
    category: 'Water',
    impellerDiameter: 285,
    speed: 1450,
    material: 'Duplex Stainless Steel (Super Duplex)',
    minFlow: 80,
    maxFlow: 400,
    headPoints: [
      { flow: 0, value: 38 },
      { flow: 260, value: 30 },
      { flow: 400, value: 15 }
    ],
    effPoints: [
      { flow: 0, value: 0 },
      { flow: 260, value: 84 },
      { flow: 400, value: 62 }
    ],
    pwrPoints: [
      { flow: 0, value: 9.8 },
      { flow: 260, value: 28.5 },
      { flow: 400, value: 32.1 }
    ],
    npshPoints: [
      { flow: 80, value: 1.2 },
      { flow: 260, value: 2.9 },
      { flow: 400, value: 6.8 }
    ],
    coeffHead: [0, 0, 0],
    coeffEff: [0, 0, 0],
    coeffPwr: [0, 0, 0],
    coeffNpsh: [0, 0, 0]
  },
  {
    id: 'gorman-t3a3',
    model: 'Gorman-Rupp T3A3-B',
    manufacturer: 'Gorman-Rupp',
    category: 'Water',
    impellerDiameter: 220,
    speed: 1750,
    material: 'Cast Iron (Spheroidal)',
    minFlow: 30,
    maxFlow: 180,
    headPoints: [
      { flow: 0, value: 28 },
      { flow: 110, value: 21 },
      { flow: 180, value: 10 }
    ],
    effPoints: [
      { flow: 0, value: 0 },
      { flow: 110, value: 72 },
      { flow: 180, value: 48 }
    ],
    pwrPoints: [
      { flow: 0, value: 3.5 },
      { flow: 110, value: 9.2 },
      { flow: 180, value: 11.5 }
    ],
    npshPoints: [
      { flow: 30, value: 1.0 },
      { flow: 110, value: 2.8 },
      { flow: 180, value: 7.0 }
    ],
    coeffHead: [0, 0, 0],
    coeffEff: [0, 0, 0],
    coeffPwr: [0, 0, 0],
    coeffNpsh: [0, 0, 0]
  }
];

// Pre-fit coefficients for initial seed data
const SEEDED_PUMPS = DEFAULT_PUMPS.map(p => ({
  ...p,
  coeffHead: fitQuadratic(p.headPoints),
  coeffEff: fitQuadratic(p.effPoints),
  coeffPwr: fitQuadratic(p.pwrPoints),
  coeffNpsh: fitQuadratic(p.npshPoints)
}));

// Setup database paths
const DATA_DIR = path.join(process.cwd(), 'data');
const PUMPS_FILE = path.join(DATA_DIR, 'pumps.json');

// Ensure data folder and file exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

if (!fs.existsSync(PUMPS_FILE)) {
  fs.writeFileSync(PUMPS_FILE, JSON.stringify(SEEDED_PUMPS, null, 2), 'utf-8');
}

// Function to read pumps database
function readPumps(): Pump[] {
  try {
    const data = fs.readFileSync(PUMPS_FILE, 'utf-8');
    return JSON.parse(data) as Pump[];
  } catch (err) {
    console.error('Error reading pumps file:', err);
    return SEEDED_PUMPS;
  }
}

// Function to write pumps database
function writePumps(pumps: Pump[]) {
  try {
    fs.writeFileSync(PUMPS_FILE, JSON.stringify(pumps, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing pumps file:', err);
  }
}

async function startServer() {
  try {
    console.log('--- Python Flask Integration Launcher ---');
    console.log('Validating Python availability inside container...');
    let pythonCmd = 'python3';
    try {
      require('child_process').execSync('python3 --version', { stdio: 'ignore' });
    } catch {
      pythonCmd = 'python';
      require('child_process').execSync('python --version', { stdio: 'ignore' });
    }

    console.log(`Python command confirmed: ${pythonCmd}`);
    console.log('Installing/verifying packages via Python Pip...');
    try {
      require('child_process').execSync(`${pythonCmd} -m pip install -r requirements.txt`, { stdio: 'inherit' });
    } catch {
      console.warn('Pip package load issue. Trying fallback install...');
      require('child_process').execSync(`${pythonCmd} -m pip install flask`, { stdio: 'inherit' });
    }

    console.log('Spawning Python Flask backend web reactor on Port 3000...');
    const child = require('child_process').spawn(pythonCmd, ['app.py'], {
      stdio: 'inherit',
      shell: true
    });

    child.on('close', (code: any) => {
      console.log(`Python Flask server closed down with status code: ${code}`);
    });

    // Return here to prevent Starting Express node server
    return;
  } catch (err: any) {
    console.error('Fallback initiated. Reason:', err.message);
    console.log('Starting default Express EJS engine fallback on Port 3000...');
  }

  const app = express();
  const PORT = 3000;

  // Set up EJS view template engine
  app.set('view engine', 'ejs');
  app.set('views', path.join(process.cwd(), 'views'));

  // Serve static UI assets from public/ folder
  app.use(express.static(path.join(process.cwd(), 'public')));
  
  app.use(express.json());

  // Home Route - Render main index template
  app.get('/', (req, res) => {
    try {
      const pumps = readPumps();
      res.render('index', { pumps });
    } catch (err: any) {
      res.status(500).send(`Server Template Initialization Error: ${err.message}`);
    }
  });

  // 1. API: Get all pumps
  app.get('/api/pumps', (req, res) => {
    const pumps = readPumps();
    res.json(pumps);
  });

  // 2. API: Get single pump
  app.get('/api/pumps/:id', (req, res) => {
    const pumps = readPumps();
    const pump = pumps.find(p => p.id === req.params.id);
    if (pump) {
      res.json(pump);
    } else {
      res.status(404).json({ error: 'Pump not found' });
    }
  });

  // 3. API: Add a new pump
  app.post('/api/pumps', (req, res) => {
    try {
      const pData = req.body as Omit<Pump, 'id' | 'coeffHead' | 'coeffEff' | 'coeffPwr' | 'coeffNpsh'>;
      
      if (!pData.model || !pData.manufacturer) {
        return res.status(400).json({ error: 'Model and Manufacturer are required.' });
      }

      const id = pData.model.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const pumps = readPumps();
      
      if (pumps.some(p => p.id === id)) {
        return res.status(400).json({ error: 'A pump with this model name already exists.' });
      }

      // Automatically solve quadratic coefficients using mathematical fitter
      const coeffHead = fitQuadratic(pData.headPoints);
      const coeffEff = fitQuadratic(pData.effPoints);
      const coeffPwr = fitQuadratic(pData.pwrPoints);
      const coeffNpsh = fitQuadratic(pData.npshPoints);

      const newPump: Pump = {
        ...pData,
        id,
        coeffHead,
        coeffEff,
        coeffPwr,
        coeffNpsh
      };

      pumps.push(newPump);
      writePumps(pumps);
      res.status(201).json(newPump);
    } catch (e: any) {
      res.status(500).json({ error: e.message || 'Error occurred adding pump' });
    }
  });

  // 4. API: Edit existing pump
  app.put('/api/pumps/:id', (req, res) => {
    try {
      const id = req.params.id;
      const pumps = readPumps();
      const index = pumps.findIndex(p => p.id === id);

      if (index === -1) {
        return res.status(404).json({ error: 'Pump not found' });
      }

      const pData = req.body as Partial<Pump>;
      
      // Merge points and re-run solver if points look updated
      const headPoints = pData.headPoints || pumps[index].headPoints;
      const effPoints = pData.effPoints || pumps[index].effPoints;
      const pwrPoints = pData.pwrPoints || pumps[index].pwrPoints;
      const npshPoints = pData.npshPoints || pumps[index].npshPoints;

      const coeffHead = pData.headPoints ? fitQuadratic(headPoints) : pumps[index].coeffHead;
      const coeffEff = pData.effPoints ? fitQuadratic(effPoints) : pumps[index].coeffEff;
      const coeffPwr = pData.pwrPoints ? fitQuadratic(pwrPoints) : pumps[index].coeffPwr;
      const coeffNpsh = pData.npshPoints ? fitQuadratic(npshPoints) : pumps[index].coeffNpsh;

      const updatedPump: Pump = {
        ...pumps[index],
        ...pData,
        id, // keep original id
        coeffHead,
        coeffEff,
        coeffPwr,
        coeffNpsh
      };

      pumps[index] = updatedPump;
      writePumps(pumps);
      res.json(updatedPump);
    } catch (e: any) {
      res.status(500).json({ error: e.message || 'Error occurred updating pump' });
    }
  });

  // 5. API: Delete a pump
  app.delete('/api/pumps/:id', (req, res) => {
    try {
      const id = req.params.id;
      const pumps = readPumps();
      const filtered = pumps.filter(p => p.id !== id);

      if (filtered.length === pumps.length) {
        return res.status(404).json({ error: 'Pump not found' });
      }

      writePumps(filtered);
      res.json({ message: 'Pump deleted successfully', id });
    } catch (e: any) {
      res.status(500).json({ error: e.message || 'Error deleting pump' });
    }
  });

  // Fallback route - Render main index template
  app.get('*', (req, res) => {
    try {
      const pumps = readPumps();
      res.render('index', { pumps });
    } catch (err: any) {
      res.status(500).send(`Server Template Initialization Error: ${err.message}`);
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pump Selection Application Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
