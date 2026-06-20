// ============================================================
// 1. KONFIGURASI & STATE MANAGEMENT
// ============================================================

// Bobot & Jenis Kriteria (SAW)
const WEIGHTS = { 
    penghasilan: 0.25, riwayatKredit: 0.25, statusPekerjaan: 0.20, 
    lamaBekerja: 0.10, tanggungan: 0.10, jumlahPinjaman: 0.05, jaminan: 0.05 
};
const CRITERIA_TYPE = { 
    penghasilan: "benefit", riwayatKredit: "benefit", statusPekerjaan: "benefit", 
    lamaBekerja: "benefit", tanggungan: "cost", jumlahPinjaman: "cost", jaminan: "benefit" 
};

// Skor Konversi Kualitatif
const PEKERJAAN_SCORE = { "Tetap": 4, "Kontrak": 3, "Freelance": 2, "Pengangguran": 1 };
const KREDIT_SCORE = { "Lancar": 3, "Pernah Telat": 2, "Kredit Macet": 1 };
const JAMINAN_SCORE = { "Sertifikat Rumah": 3, "BPKB": 2, "Tidak Ada": 1 };
const THRESHOLD = { layak: 0.70, dipertimbangkan: 0.45 };

// MANAJEMEN DATA (Local Storage)
// Mengambil data dari storage saat aplikasi pertama kali dimuat
let nasabahList = JSON.parse(localStorage.getItem('spk_nasabah_data')) || [];
let lastResult = null;

// Fungsi untuk menyimpan setiap ada perubahan (tambah/hapus)
function syncStorage() {
    localStorage.setItem('spk_nasabah_data', JSON.stringify(nasabahList));
}

// ============================================================
// 2. SAW ENGINE (Logika Perhitungan)
// ============================================================

function runSAW(data) {
    if (data.length === 0) return [];
    
    // Step 1: Konversi ke angka
    let numeric = data.map(n => ({
        ...n,
        penghasilan: parseFloat(n.penghasilan) || 0,
        tanggungan: parseInt(n.tanggungan) || 0,
        statusPekerjaan: PEKERJAAN_SCORE[n.statusPekerjaan] || 1,
        lamaBekerja: parseFloat(n.lamaBekerja) || 0,
        riwayatKredit: KREDIT_SCORE[n.riwayatKredit] || 1,
        jumlahPinjaman: parseFloat(n.jumlahPinjaman) || 0,
        jaminan: JAMINAN_SCORE[n.jaminan] || 1
    }));

    // Step 2: Tentukan nilai maksimum/minimum tiap kriteria
    let stats = {};
    Object.keys(WEIGHTS).forEach(key => {
        let vals = numeric.map(r => r[key]);
        stats[key] = {
            max: Math.max(...vals),
            min: Math.min(...vals)
        };
    });

    // Step 3: Normalisasi dan hitung nilai SAW
    return numeric.map((row, idx) => {
        let weightedSum = 0;

        Object.keys(WEIGHTS).forEach(key => {
            let value = row[key];
            let max = stats[key].max;
            let min = stats[key].min;

            let normalized = 0;
            if (CRITERIA_TYPE[key] === "benefit") {
                normalized = max === 0 ? 0 : value / max;
            } else {
                normalized = (min === 0 || value === 0) ? 0 : min / value;
            }

            weightedSum += normalized * WEIGHTS[key];
        });

        let status = weightedSum >= THRESHOLD.layak ? "Layak" : (weightedSum >= THRESHOLD.dipertimbangkan ? "Dipertimbangkan" : "Tidak Layak");

        return {
            ...data[idx],
            utilityDegree: weightedSum,
            status: status,
            creditScore: Math.round(300 + weightedSum * 550),
            risk: weightedSum >= THRESHOLD.layak ? "Rendah" : (weightedSum >= THRESHOLD.dipertimbangkan ? "Sedang" : "Tinggi")
        };
    }).sort((a, b) => b.utilityDegree - a.utilityDegree);
}

// ============================================================
// 3. UI RENDERING & ROUTING
// ============================================================

const root = document.getElementById('app-root');

function setPage(page) {
    document.querySelectorAll('.nav-menu button').forEach(b => b.classList.remove('active'));
    let activeBtn = document.getElementById(`btn-${page}`);
    if(activeBtn) activeBtn.classList.add('active');

    switch(page) {
        case 'landing': renderLanding(); break;
        case 'input': renderInput(); break;
        case 'hasil': renderHasil(); break;
        case 'dashboard': renderDashboard(); break;
        case 'riwayat': renderRiwayat(); break;
    }
    window.scrollTo(0,0);
}

function renderLanding() {
    root.innerHTML = `
        <section class="hero">
            <div style="background: rgba(96,165,250,0.15); padding: 6px 18px; border-radius: 30px; font-size: 13px; color: #93c5fd; margin-bottom: 20px;">🚀 Metode SAW (Simple Additive Weighting)</div>
            <h1>Sistem Pendukung Keputusan<br><span style="color: #60a5fa">Kelayakan Nasabah Pinjaman</span></h1>
            <p>Analisis kredit objektif & terstruktur untuk membantu pengambilan keputusan perbankan secara akurat.</p>
            <div style="display: flex; gap: 16px;">
                <button class="btn-cta" style="padding: 14px 32px; font-size: 16px; background: #2563eb; color: white;" onclick="setPage('input')">📝 Mulai Analisis</button>
                <button class="btn-cta" style="padding: 14px 32px; font-size: 16px; background: rgba(255,255,255,0.1); color: white; border: 1px solid white;" onclick="setPage('dashboard')">📊 Dashboard</button>
            </div>
        </section>
    `;
}

function renderInput() {
    root.innerHTML = `
        <div class="container">
            <h1 style="margin-bottom: 24px;">📝 Input Data Nasabah</h1>
            <div class="card">
                <form id="formNasabah">
                    <div class="grid-4" style="grid-template-columns: 1fr 1fr;">
                        <div class="form-group"><label>Nama Lengkap</label><input type="text" id="nama" required placeholder="Contoh: Budi Santoso"></div>
                        <div class="form-group"><label>NIK (16 Digit)</label><input type="text" id="nik" required maxlength="16"></div>
                        <div class="form-group"><label>Penghasilan Bulanan (Rp)</label><input type="number" id="penghasilan" required></div>
                        <div class="form-group"><label>Jumlah Pinjaman (Rp)</label><input type="number" id="pinjaman" required></div>
                        <div class="form-group">
                            <label>Status Pekerjaan</label>
                            <select id="pekerjaan"><option>Tetap</option><option>Kontrak</option><option>Freelance</option><option>Pengangguran</option></select>
                        </div>
                        <div class="form-group">
                            <label>Riwayat Kredit</label>
                            <select id="kredit"><option>Lancar</option><option>Pernah Telat</option><option>Kredit Macet</option></select>
                        </div>
                        <div class="form-group"><label>Lama Bekerja (Tahun)</label><input type="number" id="lamaBekerja" required></div>
                        <div class="form-group"><label>Tanggungan (Orang)</label><input type="number" id="tanggungan" required></div>
                        <div class="form-group">
                            <label>Jaminan</label>
                            <select id="jaminan"><option>Sertifikat Rumah</option><option>BPKB</option><option>Tidak Ada</option></select>
                        </div>
                    </div>
                    <div style="text-align: right; margin-top: 20px;">
                        <button type="submit" class="btn-cta" style="background: #2563eb; color: white; padding: 12px 30px;">🔍 Proses Analisis</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    document.getElementById('formNasabah').onsubmit = (e) => {
        e.preventDefault();
        const newData = {
            id: Date.now(),
            nama: document.getElementById('nama').value,
            nik: document.getElementById('nik').value,
            penghasilan: document.getElementById('penghasilan').value,
            jumlahPinjaman: document.getElementById('pinjaman').value,
            statusPekerjaan: document.getElementById('pekerjaan').value,
            riwayatKredit: document.getElementById('kredit').value,
            lamaBekerja: document.getElementById('lamaBekerja').value,
            tanggungan: document.getElementById('tanggungan').value,
            jaminan: document.getElementById('jaminan').value,
            tanggal: new Date().toLocaleDateString('id-ID')
        };
        
        // Simpan ke List & LocalStorage
        nasabahList.push(newData);
        syncStorage();

        // Hitung hasil khusus untuk data terbaru ini
        const analisis = runSAW([newData]);
        lastResult = { nasabah: newData, hasil: analisis[0] };
        setPage('hasil');
    };
}

function renderHasil() {
    if(!lastResult) { setPage('input'); return; }
    const { nasabah, hasil } = lastResult;
    root.innerHTML = `
        <div class="container">
            <h1 style="margin-bottom: 24px;">📊 Hasil Analisis Baru</h1>
            <div class="card" style="text-align: center; border-top: 5px solid ${hasil.status === 'Layak' ? '#10b981' : '#f59e0b'}">
                <div style="font-size: 50px;">${hasil.status === 'Layak' ? '✅' : '⚠️'}</div>
                <h2 style="font-size: 32px;">${hasil.status}</h2>
                <p style="color: var(--text-muted)">Keputusan untuk nasabah <b>${nasabah.nama}</b></p>
                <div class="grid-4" style="margin-top: 30px;">
                    <div class="card"><h4>${hasil.creditScore}</h4><p>Credit Score</p></div>
                    <div class="card"><h4>${hasil.utilityDegree.toFixed(4)}</h4><p>Utility Index</p></div>
                    <div class="card"><h4>${hasil.risk}</h4><p>Tingkat Risiko</p></div>
                </div>
                <button class="btn-cta" style="background: var(--primary); color: white; margin-top: 20px;" onclick="setPage('riwayat')">Lihat Semua Riwayat</button>
            </div>
        </div>
    `;
}

function renderDashboard() {
    const analysis = runSAW(nasabahList);
    const stats = {
        total: nasabahList.length,
        layak: analysis.filter(a => a.status === 'Layak').length,
        timbang: analysis.filter(a => a.status === 'Dipertimbangkan').length,
        tidak: analysis.filter(a => a.status === 'Tidak Layak').length,
    };

    root.innerHTML = `
        <div class="container">
            <h1>📊 Dashboard Statistik</h1>
            <div class="grid-4" style="margin-top: 20px;">
                <div class="card"><h3>${stats.total}</h3><p>Total Data</p></div>
                <div class="card" style="color: #10b981"><h3>${stats.layak}</h3><p>Layak</p></div>
                <div class="card" style="color: #f59e0b"><h3>${stats.timbang}</h3><p>Ditimbang</p></div>
                <div class="card" style="color: #ef4444"><h3>${stats.tidak}</h3><p>Ditolak</p></div>
            </div>
            <div class="card"><canvas id="chartStatus" height="120"></canvas></div>
        </div>
    `;

    new Chart(document.getElementById('chartStatus'), {
        type: 'doughnut',
        data: {
            labels: ['Layak', 'Ditimbang', 'Ditolak'],
            datasets: [{
                data: [stats.layak, stats.timbang, stats.tidak],
                backgroundColor: ['#10b981', '#f59e0b', '#ef4444']
            }]
        }
    });
}

function renderRiwayat() {
    const analysis = runSAW(nasabahList);
    root.innerHTML = `
        <div class="container">
            <h1>📋 Riwayat Pengajuan</h1>
            <div class="card" style="padding: 0; overflow-x: auto; margin-top: 20px;">
                <table>
                    <thead>
                        <tr>
                            <th>Nama</th>
                            <th>Kredit Score</th>
                            <th>Status</th>
                            <th>Tanggal</th>
                            <th>Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${analysis.map(n => `
                            <tr>
                                <td><b>${n.nama}</b><br><small>${n.nik}</small></td>
                                <td>${n.creditScore}</td>
                                <td><span class="badge ${n.status === 'Layak' ? 'badge-layak' : (n.status === 'Dipertimbangkan' ? 'badge-timbang' : 'badge-tidak')}">${n.status}</span></td>
                                <td>${n.tanggal}</td>
                                <td><button onclick="deleteData(${n.id})" style="color: red; border:none; background:none; cursor:pointer;">Hapus</button></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
                ${analysis.length === 0 ? '<p style="padding: 20px; text-align:center">Belum ada data nasabah.</p>' : ''}
            </div>
        </div>
    `;
}

function deleteData(id) {
    if(confirm('Hapus data nasabah ini secara permanen?')) {
        nasabahList = nasabahList.filter(n => n.id !== id);
        syncStorage(); // Update LocalStorage setelah hapus
        renderRiwayat();
    }
}

// Jalankan Halaman Pertama
setPage('landing');