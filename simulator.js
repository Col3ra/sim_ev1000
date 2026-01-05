const app = {
    start: () => {
        try {
            const h = document.getElementById('input-height').value;
            const w = document.getElementById('input-weight').value;
            const a = document.getElementById('input-age').value;
            const s = document.getElementById('input-sex').value;
            
            document.getElementById('setup-screen').classList.add('hidden');
            const monitor = document.getElementById('monitor-screen');
            monitor.classList.remove('hidden');
            app.switchView('physio'); // Por defecto
            
            sim.initPatient(h, w, a, s);
            setTimeout(() => { ui.initGauges(); ui.initChart(); }, 200);

        } catch (e) { console.error(e); }
    },
    reset: () => { location.reload(); },
    
    switchView: (viewName) => {
        // Ocultar todo
        document.querySelectorAll('.view-panel').forEach(el => {
            el.classList.remove('active');
            el.classList.add('hidden');
        });
        
        // Mostrar seleccionado
        const selected = document.getElementById(`view-${viewName}`);
        if(selected) { 
            selected.classList.remove('hidden'); 
            // Para physio usamos una clase especial de grid, para cockpit flex/grid normal
            if(viewName === 'physio') selected.style.display = 'grid'; 
            else selected.style.display = 'flex';
            
            selected.classList.add('active'); 
        }

        document.querySelectorAll('.nav-btn').forEach(el => el.classList.remove('active'));
        const btnIndex = viewName === 'physio' ? 0 : 1;
        document.querySelectorAll('.nav-btn')[btnIndex].classList.add('active');
        
        // Redibujado seguro de Gauges según la vista
        if(viewName === 'cockpit') {
             setTimeout(() => {
                 ['svi', 'vvs', 'ci', 'map'].forEach(k => {
                     if(ui.gauges[k]) { ui.gauges[k].update({ width: 300, height: 150 }); ui.gauges[k].draw(); }
                 });
             }, 50);
        }
        if(viewName === 'physio') {
             setTimeout(() => {
                 ['p_ivs', 'p_vs', 'p_vvs', 'p_scvo2'].forEach(k => {
                     if(ui.gauges[k]) { ui.gauges[k].update({ width: 140, height: 140 }); ui.gauges[k].draw(); }
                 });
             }, 50);
        }
    }
};

class HemodynamicEngine {
    constructor() {
        this.patient = {};
        this.params = { hr: 75, svi: 45, svri: 2000, gedi: 720, elwi: 6, cvp: 8, vvs: 12 };
        this.interval = null;
    }
    initPatient(h, w, a, s) {
        const bsa = 0.007184 * Math.pow(w, 0.425) * Math.pow(h, 0.725);
        this.patient = { height: h, weight: w, age: a, sex: s, bsa: bsa.toFixed(2) };
        this.startLoop();
    }
    calculate() {
        const p = this.patient; const v = this.params;
        const noise = () => (Math.random() - 0.5) * 2; 
        
        // Cálculos Base
        const sv = v.svi * p.bsa; // VS absoluto
        const co = (sv * v.hr) / 1000; 
        const ci = co / p.bsa; 
        let map = ((ci * v.svri) / 80) * 2.8 + v.cvp; 
        const gef = (sv / (v.gedi * p.bsa / 4)) * 100;
        const pvpi = v.elwi / (v.gedi / 4);

        // Cálculo ScvO2 (Estimación: Depende de CI y Hb. Asumimos Hb normal)
        // Normal 70-80%. Cae si bajo CI.
        let scvo2 = 75 + (ci - 3.0) * 10;
        if (scvo2 > 90) scvo2 = 90;
        if (scvo2 < 40) scvo2 = 40;

        return {
            hr: Math.round(v.hr + noise()), 
            map: Math.round(map + noise()),
            ci: ci.toFixed(1), 
            svi: Math.round(v.svi + noise()),
            vs: Math.round(sv + noise()), // VS Absoluto
            svri: Math.round(v.svri + (noise()*10)), 
            gedi: Math.round(v.gedi + (noise()*5)),
            elwi: v.elwi.toFixed(1), 
            gef: Math.round(gef), 
            pvpi: pvpi.toFixed(1),
            cvp: v.cvp, 
            vvs: Math.round(v.vvs + noise()),
            scvo2: Math.round(scvo2 + noise()) // Sat. Venosa Central
        };
    }
    applyScenario(name) {
        let target = {};
        switch(name) {
            case 'normal': target = { hr: 70, svi: 42, svri: 1900, gedi: 700, elwi: 6, cvp: 8, vvs: 10 }; break;
            case 'hemorrhage': target = { hr: 125, svi: 20, svri: 3200, gedi: 420, elwi: 4, cvp: 2, vvs: 28 }; break;
            case 'sepsis': target = { hr: 110, svi: 48, svri: 600, gedi: 650, elwi: 10, cvp: 6, vvs: 16 }; break;
            case 'hf': target = { hr: 95, svi: 25, svri: 2400, gedi: 950, elwi: 14, cvp: 18, vvs: 8 }; break;
        }
        this.params = target; this.updateDisplay();
    }
    startLoop() {
        if(this.interval) clearInterval(this.interval);
        this.interval = setInterval(() => { this.updateDisplay(); }, 1000);
        this.updateDisplay();
    }
    updateDisplay() {
        const data = this.calculate();
        const setTxt = (id, val) => { const el = document.getElementById(id); if(el) el.innerText = val; };
        
        // Textos Diagrama y Header
        setTxt('display-patient-info', `ID: SIM-001 | BSA: ${this.patient.bsa}m²`);
        setTxt('val-hr', data.hr); setTxt('val-map-header', data.map); setTxt('val-svri', data.svri); setTxt('val-scvo2-header', data.scvo2);
        
        setTxt('val-gedi', data.gedi); setTxt('val-elwi', data.elwi); setTxt('val-pvpi', data.pvpi);
        setTxt('val-gef', data.gef); setTxt('val-pvc', data.cvp); setTxt('val-ci', data.ci);
        setTxt('val-vvs', data.vvs); 
        
        // Nuevos Textos Diagrama
        setTxt('val-pam', data.map);
        setTxt('val-ivs-diagram', data.svi);

        // Actualizar Gráficos
        ui.updateGauges(data); 
        ui.updateChart(data.vvs, data.svi);
    }
}

const ui = {
    gauges: {}, chart: null,
    
    initGauges: () => {
        if (typeof RadialGauge === 'undefined') return;

        // Configuración Base
        const baseOpts = {
            type: "radial-gauge", startAngle: 90, ticksAngle: 180, valueBox: false,
            animationDuration: 500, animationRule: "linear",
            colorPlate: "#222", colorMajorTicks: "#f5f5f5", colorMinorTicks: "#ddd",
            colorNumbers: "#ccc", colorNeedle: "rgba(240, 128, 128, 1)", 
            needleType: "arrow", needleWidth: 2, borders: false, borderShadowWidth: 0
        };

        // --- DIALES VISTA PHYSIO (VERTICALES) ---
        // IVS (mL/lat/m2)
        ui.gauges.p_ivs = new RadialGauge({
            ...baseOpts, renderTo: 'gauge-p-ivs', width: 140, height: 140,
            minValue: 0, maxValue: 80, fontNumbersSize: 18,
            highlights: [ { from: 35, to: 45, color: "rgba(0, 255, 0, .4)" } ] // Verde Normal
        }).draw();

        // VS (mL/lat)
        ui.gauges.p_vs = new RadialGauge({
            ...baseOpts, renderTo: 'gauge-p-vs', width: 140, height: 140,
            minValue: 0, maxValue: 150, fontNumbersSize: 18,
            highlights: [ { from: 60, to: 100, color: "rgba(0, 255, 0, .4)" } ]
        }).draw();

        // VVS (%)
        ui.gauges.p_vvs = new RadialGauge({
            ...baseOpts, renderTo: 'gauge-p-vvs', width: 140, height: 140,
            minValue: 0, maxValue: 40, fontNumbersSize: 18,
            highlights: [ 
                { from: 0, to: 13, color: "rgba(0, 255, 0, .4)" }, 
                { from: 13, to: 40, color: "rgba(255, 0, 0, .4)" } 
            ]
        }).draw();

        // ScvO2 (%)
        ui.gauges.p_scvo2 = new RadialGauge({
            ...baseOpts, renderTo: 'gauge-p-scvo2', width: 140, height: 140,
            minValue: 30, maxValue: 100, fontNumbersSize: 18,
            highlights: [ 
                { from: 0, to: 65, color: "rgba(255, 0, 0, .4)" }, 
                { from: 65, to: 70, color: "rgba(255, 255, 0, .4)" }, 
                { from: 70, to: 100, color: "rgba(0, 255, 0, .4)" } 
            ]
        }).draw();


        // --- DIALES VISTA COCKPIT ---
        const cockOpts = { ...baseOpts, width: 300, height: 150, fontNumbersSize: 20 };
        
        ui.gauges.svi = new RadialGauge({ ...cockOpts, renderTo: 'gauge-svi', maxValue: 80, title: "IVS", highlights: [{ from: 35, to: 45, color: "rgba(0, 255, 0, .3)" }] }).draw();
        ui.gauges.vvs = new RadialGauge({ ...cockOpts, renderTo: 'gauge-vvs', maxValue: 40, title: "VVS", highlights: [{ from: 0, to: 13, color: "rgba(0, 255, 0, .3)" }, { from: 13, to: 40, color: "rgba(255, 0, 0, .3)" }] }).draw();
        ui.gauges.ci = new RadialGauge({ ...cockOpts, renderTo: 'gauge-ci', maxValue: 8, minValue: 0, title: "IC", highlights: [{ from: 2.5, to: 4.0, color: "rgba(0, 255, 0, .3)" }] }).draw();
        ui.gauges.map = new RadialGauge({ ...cockOpts, renderTo: 'gauge-map', maxValue: 140, title: "PAM", highlights: [{ from: 65, to: 90, color: "rgba(0, 255, 0, .3)" }] }).draw();
    },

    updateGauges: (data) => {
        // Cockpit
        if(ui.gauges.svi) ui.gauges.svi.value = data.svi;
        if(ui.gauges.vvs) ui.gauges.vvs.value = data.vvs;
        if(ui.gauges.ci) ui.gauges.ci.value = data.ci;
        if(ui.gauges.map) ui.gauges.map.value = data.map;
        
        // Physio Sidebar
        if(ui.gauges.p_ivs) ui.gauges.p_ivs.value = data.svi;
        if(ui.gauges.p_vs) ui.gauges.p_vs.value = data.vs;
        if(ui.gauges.p_vvs) ui.gauges.p_vvs.value = data.vvs;
        if(ui.gauges.p_scvo2) ui.gauges.p_scvo2.value = data.scvo2;
    },

    initChart: () => {
        if (typeof Chart === 'undefined') return;
        const ctx = document.getElementById('starlingChart');
        if(!ctx) return;
        const baseCurve = [];
        for(let i=0; i<=35; i+=1) { baseCurve.push({x: i, y: 30 * Math.log(i + 1)}); }
        ui.chart = new Chart(ctx.getContext('2d'), {
            type: 'scatter',
            data: {
                datasets: [
                    { label: 'Paciente', data: [{x: 10, y: 40}], backgroundColor: '#ffd700', pointRadius: 6 },
                    { label: 'Curva', data: baseCurve, showLine: true, borderColor: 'rgba(255, 255, 255, 0.2)', borderWidth: 2, pointRadius: 0 }
                ]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { display: false, min: 0, max: 35 }, y: { display: false, min: 0, max: 80 } } }
        });
    },
    updateChart: (vvs, svi) => {
        if(ui.chart) { ui.chart.data.datasets[0].data[0] = { x: vvs, y: svi }; ui.chart.update('none'); }
    }
};

const sim = new HemodynamicEngine();