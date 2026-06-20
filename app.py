import os
import json
import re
from flask import Flask, render_template, jsonify, request, abort

app = Flask(__name__, static_folder='static', template_folder='templates')

def fit_quadratic(points):
    """
    Fits a second-order polynomial y = a*x^2 + b*x + c to three points.
    Matches the TypeScript implementation in fitQuadratic exactly.
    """
    p1, p2, p3 = points
    x1, y1 = float(p1['flow']), float(p1['value'])
    x2, y2 = float(p2['flow']), float(p2['value'])
    x3, y3 = float(p3['flow']), float(p3['value'])

    # Tiny jitter to avoid division-by-zero
    if abs(x1 - x2) < 0.01:
        x2 += 0.1
    if abs(x2 - x3) < 0.01:
        x3 += 0.2
    if abs(x1 - x3) < 0.01:
        x3 += 0.3

    d1 = (x1 - x2) * (x1 - x3)
    d2 = (x2 - x1) * (x2 - x3)
    d3 = (x3 - x1) * (x3 - x2)

    if abs(d1) < 1e-9 or abs(d2) < 1e-9 or abs(d3) < 1e-9:
        return [0.0, 0.0, float(round((y1 + y2 + y3) / 3.0, 4))]

    a = y1 / d1 + y2 / d2 + y3 / d3
    b = -((y1 * (x2 + x3)) / d1 + (y2 * (x1 + x3)) / d2 + (y3 * (x1 + x2)) / d3)
    c = (y1 * x2 * x3) / d1 + (y2 * x1 * x3) / d2 + (y3 * x1 * x2) / d3

    return [
        float(round(a, 8)),
        float(round(b, 6)),
        float(round(c, 4))
    ]

# Default Seed data
DEFAULT_PUMPS = [
  {
    'id': 'warman-4-3-cah',
    'model': 'Warman 4/3 C-AH',
    'manufacturer': 'Warman',
    'category': 'Slurry',
    'impellerDiameter': 245,
    'speed': 1200,
    'material': 'Ultrachrome A05 (High Chrome)',
    'minFlow': 20,
    'maxFlow': 120,
    'headPoints': [
      { 'flow': 0, 'value': 32 },
      { 'flow': 70, 'value': 25 },
      { 'flow': 120, 'value': 12 }
    ],
    'effPoints': [
      { 'flow': 0, 'value': 0 },
      { 'flow': 70, 'value': 68 },
      { 'flow': 120, 'value': 45 }
    ],
    'pwrPoints': [
      { 'flow': 0, 'value': 5.2 },
      { 'flow': 70, 'value': 11.5 },
      { 'flow': 120, 'value': 14.8 }
    ],
    'npshPoints': [
      { 'flow': 20, 'value': 1.5 },
      { 'flow': 70, 'value': 3.2 },
      { 'flow': 120, 'value': 6.5 }
    ]
  },
  {
    'id': 'warman-8-6-eah',
    'model': 'Warman 8/6 E-AH',
    'manufacturer': 'Warman',
    'category': 'Slurry',
    'impellerDiameter': 457,
    'speed': 900,
    'material': 'Natural Rubber R55',
    'minFlow': 100,
    'maxFlow': 550,
    'headPoints': [
      { 'flow': 0, 'value': 45 },
      { 'flow': 350, 'value': 36 },
      { 'flow': 550, 'value': 18 }
    ],
    'effPoints': [
      { 'flow': 0, 'value': 0 },
      { 'flow': 350, 'value': 74 },
      { 'flow': 550, 'value': 50 }
    ],
    'pwrPoints': [
      { 'flow': 0, 'value': 24.5 },
      { 'flow': 350, 'value': 65.0 },
      { 'flow': 550, 'value': 88.0 }
    ],
    'npshPoints': [
      { 'flow': 100, 'value': 2.2 },
      { 'flow': 350, 'value': 4.8 },
      { 'flow': 550, 'value': 9.5 }
    ]
  },
  {
    'id': 'sulzer-app-44',
    'model': 'Sulzer APP 44-250',
    'manufacturer': 'Sulzer',
    'category': 'Water',
    'impellerDiameter': 285,
    'speed': 1450,
    'material': 'Duplex Stainless Steel (Super Duplex)',
    'minFlow': 80,
    'maxFlow': 400,
    'headPoints': [
      { 'flow': 0, 'value': 38 },
      { 'flow': 260, 'value': 30 },
      { 'flow': 400, 'value': 15 }
    ],
    'effPoints': [
      { 'flow': 0, 'value': 0 },
      { 'flow': 260, 'value': 84 },
      { 'flow': 400, 'value': 62 }
    ],
    'pwrPoints': [
      { 'flow': 0, 'value': 9.8 },
      { 'flow': 260, 'value': 28.5 },
      { 'flow': 400, 'value': 32.1 }
    ],
    'npshPoints': [
      { 'flow': 80, 'value': 1.2 },
      { 'flow': 260, 'value': 2.9 },
      { 'flow': 400, 'value': 6.8 }
    ]
  },
  {
    'id': 'gorman-t3a3',
    'model': 'Gorman-Rupp T3A3-B',
    'manufacturer': 'Gorman-Rupp',
    'category': 'Water',
    'impellerDiameter': 220,
    'speed': 1750,
    'material': 'Cast Iron (Spheroidal)',
    'minFlow': 30,
    'maxFlow': 180,
    'headPoints': [
      { 'flow': 0, 'value': 28 },
      { 'flow': 110, 'value': 21 },
      { 'flow': 180, 'value': 10 }
    ],
    'effPoints': [
      { 'flow': 0, 'value': 0 },
      { 'flow': 110, 'value': 72 },
      { 'flow': 180, 'value': 48 }
    ],
    'pwrPoints': [
      { 'flow': 0, 'value': 3.5 },
      { 'flow': 110, 'value': 9.2 },
      { 'flow': 180, 'value': 11.5 }
    ],
    'npshPoints': [
      { 'flow': 30, 'value': 1.0 },
      { 'flow': 110, 'value': 2.8 },
      { 'flow': 180, 'value': 7.0 }
    ]
  }
]

# Compute coefficients for seeded pumps
for p in DEFAULT_PUMPS:
    p['coeffHead'] = fit_quadratic(p['headPoints'])
    p['coeffEff'] = fit_quadratic(p['effPoints'])
    p['coeffPwr'] = fit_quadratic(p['pwrPoints'])
    p['coeffNpsh'] = fit_quadratic(p['npshPoints'])

DATA_DIR = os.path.join(os.getcwd(), 'data')
PUMPS_FILE = os.path.join(DATA_DIR, 'pumps.json')

def ensure_db_exists():
    if not os.path.exists(DATA_DIR):
        os.makedirs(DATA_DIR, exist_ok=True)
    if not os.path.exists(PUMPS_FILE):
        with open(PUMPS_FILE, 'w', encoding='utf-8') as f:
            json.dump(DEFAULT_PUMPS, f, indent=2, ensure_ascii=False)

def read_pumps():
    ensure_db_exists()
    try:
        with open(PUMPS_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        print(f"Error reading pumps db: {e}")
        return DEFAULT_PUMPS

def write_pumps(pumps):
    ensure_db_exists()
    try:
        with open(PUMPS_FILE, 'w', encoding='utf-8') as f:
            json.dump(pumps, f, indent=2, ensure_ascii=False)
    except Exception as e:
        print(f"Error writing pumps db: {e}")

# Routes
@app.route('/')
def home():
    try:
        pumps = read_pumps()
        return render_template('index.html', pumps=pumps)
    except Exception as err:
        return f"Server Template Initialization Error: {err}", 500

# 1. API: Get all pumps
@app.route('/api/pumps', methods=['GET'])
def get_pumps():
    pumps = read_pumps()
    return jsonify(pumps)

# 2. API: Get single pump
@app.route('/api/pumps/<string:id>', methods=['GET'])
def get_pump(id):
    pumps = read_pumps()
    pump = next((p for p in pumps if p['id'] == id), None)
    if pump:
        return jsonify(pump)
    else:
        return jsonify({'error': 'Pump not found'}), 404

# 3. API: Add new pump
@app.route('/api/pumps', methods=['POST'])
def add_pump():
    try:
        p_data = request.json
        if not p_data or 'model' not in p_data or 'manufacturer' not in p_data:
            return jsonify({'error': 'Model and Manufacturer are required.'}), 400

        model = p_data['model']
        manufacturer = p_data['manufacturer']
        
        # Regex to generate lowercase hyphenated id
        pump_id = re.sub(r'[^a-z0-9]+', '-', model.lower())
        pump_id = pump_id.strip('-')

        pumps = read_pumps()
        if any(p['id'] == pump_id for p in pumps):
            return jsonify({'error': 'A pump with this model name already exists.'}), 400

        # Run solver for quadratic regressions
        payload = p_data.copy()
        payload['id'] = pump_id
        payload['coeffHead'] = fit_quadratic(p_data['headPoints'])
        payload['coeffEff'] = fit_quadratic(p_data['effPoints'])
        payload['coeffPwr'] = fit_quadratic(p_data['pwrPoints'])
        payload['coeffNpsh'] = fit_quadratic(p_data['npshPoints'])

        pumps.append(payload)
        write_pumps(pumps)
        return jsonify(payload), 201

    except Exception as e:
        return jsonify({'error': str(e)}), 500

# 4. API: Edit pump
@app.route('/api/pumps/<string:id>', methods=['PUT'])
def edit_pump(id):
    try:
        p_data = request.json
        pumps = read_pumps()
        index = next((i for i, p in enumerate(pumps) if p['id'] == id), -1)

        if index == -1:
            return jsonify({'error': 'Pump not found'}), 404

        existing = pumps[index]
        
        # Update fields
        for key in ['model', 'manufacturer', 'category', 'material', 'impellerDiameter', 'speed', 'minFlow', 'maxFlow']:
            if key in p_data:
                existing[key] = p_data[key]

        # Points
        for key in ['headPoints', 'effPoints', 'pwrPoints', 'npshPoints']:
            if key in p_data:
                existing[key] = p_data[key]

        # Recalculate if points were updated
        existing['coeffHead'] = fit_quadratic(existing['headPoints'])
        existing['coeffEff'] = fit_quadratic(existing['effPoints'])
        existing['coeffPwr'] = fit_quadratic(existing['pwrPoints'])
        existing['coeffNpsh'] = fit_quadratic(existing['npshPoints'])

        pumps[index] = existing
        write_pumps(pumps)
        return jsonify(existing)

    except Exception as e:
        return jsonify({'error': str(e)}), 500

# 5. API: Delete pump
@app.route('/api/pumps/<string:id>', methods=['DELETE'])
def delete_pump(id):
    try:
        pumps = read_pumps()
        filtered = [p for p in pumps if p['id'] != id]

        if len(filtered) == len(pumps):
            return jsonify({'error': 'Pump not found'}), 404

        write_pumps(filtered)
        return jsonify({'message': 'Pump deleted successfully', 'id': id})

    except Exception as e:
        return jsonify({'error': str(e)}), 500

# Catch-all fallback
@app.route('/<path:path>')
def catch_all(path):
    try:
        pumps = read_pumps()
        return render_template('index.html', pumps=pumps)
    except Exception as err:
        return f"Server Template Initialization Error: {err}", 500

if __name__ == '__main__':
    # Bind to host 0.0.0.0 and port 3000 (standard for preview)
    app.run(host='0.0.0.0', port=3000, debug=True)
