// ===================== SIDEBAR TOGGLE =====================
let sidebarOpen = false;
const sidebar = document.getElementById("sidebar");
let buttonValue = false;

// ===================== POSKO BANJIR DKI =====================
const poskoUrl = "https://poskobanjir.dsdadki.web.id/";
const poskoRefreshInterval = 60_000;
const poskoStatusLabels = {
  "icon-normal.png": { label: "NORMAL", level: "normal" },
  "icon-siaga1.png": { label: "SIAGA 1", level: "siaga1" },
  "icon-siaga2.png": { label: "SIAGA 2", level: "siaga2" },
  "icon-siaga2.gif": { label: "SIAGA 2", level: "siaga2" },
  "icon-siaga3.png": { label: "SIAGA 3", level: "siaga3" },
};

async function ambilDataPosko() {
  const syncStatusElement = document.getElementById("posko-sync-status");

  try {
    const response = await fetch(poskoUrl, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Situs sumber merespons HTTP ${response.status}`);
    }

    const sourceHtml = await response.text();
    const sourceDocument = new DOMParser().parseFromString(sourceHtml, "text/html");
    const stationRow = Array.from(sourceDocument.querySelectorAll("tr")).find(
      (row) => row.cells[1]?.textContent.trim() === "P.S. Angke Hulu 1"
    );

    if (!stationRow || stationRow.cells.length < 8) {
      throw new Error("Data P.S. Angke Hulu 1 tidak ditemukan di situs sumber");
    }

    const height = stationRow.cells[3].textContent.trim();
    const statusImage = stationRow.cells[7].querySelector("img");
    const statusFilename = statusImage?.getAttribute("src")?.split("/").pop().toLowerCase();
    const status = poskoStatusLabels[statusFilename];

    if (!height || !status) {
      throw new Error("Data tinggi air atau status siaga dari sumber tidak valid");
    }

    document.getElementById("posko-nama").textContent = stationRow.cells[1].textContent.trim();
    document.getElementById("posko-tinggi").textContent = `${height} cm`;

    const statusElement = document.getElementById("posko-status");
    statusElement.textContent = status.label;
    statusElement.dataset.level = status.level;

    const sourceDate = stationRow.cells[5].textContent.trim();
    const sourceTime = stationRow.cells[6].textContent.trim();
    document.getElementById("posko-waktu-sumber").textContent =
      `Waktu data sumber: ${sourceDate} ${sourceTime}`;
    syncStatusElement.textContent =
      `Disinkronkan ${new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      })} WIB · pembaruan otomatis tiap 1 menit`;
  } catch (error) {
    console.error("Gagal menyinkronkan data Posko Banjir:", error);
    syncStatusElement.textContent = "Gagal menyinkronkan data. Mencoba lagi dalam 1 menit.";
  } finally {
    window.setTimeout(ambilDataPosko, poskoRefreshInterval);
  }
}

ambilDataPosko();

window.openSidebar = function () {
  if (!sidebarOpen) {
    sidebar.classList.add("sidebar-responsive");
    sidebarOpen = true;
  }
}

window.closeSidebar = function () {
  if (sidebarOpen) {
    sidebar.classList.remove("sidebar-responsive");
    sidebarOpen = false;
  }
}

const pushButton = document.getElementById('push-button');
if (pushButton) {
  pushButton.addEventListener('click', function() {
    buttonValue = !buttonValue; // Toggle the boolean value
    const indicator = document.getElementById('indicator');
    if (indicator) {
      // Change the icon based on buttonValue
      if (buttonValue) {
        indicator.textContent = 'notifications'; // Change icon to "notifications"
      } else {
        indicator.textContent = 'notifications_active'; // Change icon back to "notifications_active"
      }
    }
  });
}


// ===================== FETCH DATA BMKG =====================
const api_url =
  "https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=31.73.01.1002";

// ambil data dari API
async function ambilDataCuaca() {
  try {
    const res = await fetch(api_url);
    if (!res.ok) throw new Error("Gagal ambil data API");
    const data = await res.json();

    // contoh: ambil prakiraan pertama hari pertama
    const prakiraan = data.data[0].cuaca[0][0];

    // lokasi
    const kec = data.lokasi.kecamatan || "N/A";
    const kota = data.lokasi.kotkab || "N/A";
    document.getElementById(
      "lokasi-info"
    ).textContent = `${kec}, ${kota}`;

    const suhu = prakiraan.t || "N/A";
    const kelembapan = prakiraan.hu || "N/A";
    const kecepatanAngin = prakiraan.ws || "N/A";
    const arahAngin = prakiraan.wd || "N/A";
    const desc = prakiraan.weather_desc || "N/A";
    const img = prakiraan.image ? prakiraan.image.replace(/ /g, "%20") : "";

    // update ke card dashboard
    document.querySelectorAll(".card span.font-weight-bold")[0].textContent =
      desc;
    document.querySelectorAll(".card span.font-weight-bold")[1].textContent =
      suhu + " °C";
    document.querySelectorAll(".card span.font-weight-bold")[2].textContent =
      kelembapan + " %";

    // opsional: update chart
    updateCharts(data.data[0].cuaca[0]);
  } catch (err) {
    console.error("ERROR:", err.message);
  }
}

ambilDataCuaca();


// ===================== FIREBASE SETUP =====================
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js";
import { getDatabase, ref, onValue, push, set, query, limitToLast } from "https://www.gstatic.com/firebasejs/12.2.1/firebase-database.js";

// Config Firebase asli dari project lo
const firebaseConfig = {
  apiKey: "AIzaSyCn8IOK4iEDOCkvJDAWLU3qeuU8RkkuEJU",
  authDomain: "early-flood-detection-system-1.firebaseapp.com",
  databaseURL: "https://early-flood-detection-system-1-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "early-flood-detection-system-1",
  storageBucket: "early-flood-detection-system-1.appspot.com",
  messagingSenderId: "737076359595",
  appId: "1:737076359595:web:55b7baabddc56f61b4a2ee"
};

// Init Firebase
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// Variabel penampung nilai air real-time saat ini untuk di-push per jam
let tinggiAirSekarang = 0;


// ===================== AMBIL DATA TINGGI AIR REAL-TIME =====================
function ambilDataTinggiAir() {
  const tinggiAirRef = ref(db, "water_level"); 

  onValue(tinggiAirRef, (snapshot) => {
    const angkaElement = document.getElementById("jarak-angka");
    const kategoriElement = document.getElementById("status-kategori");

    if (snapshot.exists()) {
      const rawJarak = snapshot.val();
      const jarak = Math.round(Number(rawJarak));
      
      // Simpan ke variabel global agar fungsi interval jam-jaman bisa baca nilai terbaru
      tinggiAirSekarang = jarak;

      let kategori = "";
      let warna = "";

      // Logika threshold baru yang lo tentukan tadi
      if (jarak > 200) {
        kategori = "AMAN";
        warna = "#2ecc71"; 
      } else if (jarak <= 200 && jarak > 190) {
        kategori = "WASPADA";
        warna = "#f1c40f"; 
      } else {
        kategori = "BAHAYA";
        warna = "#e74c3c"; 
      }

      if (angkaElement) angkaElement.textContent = jarak + " cm";
      if (kategoriElement) {
        kategoriElement.textContent = kategori;
        kategoriElement.style.color = warna;
      }
    }
  });
}

ambilDataTinggiAir();


// ===================== LOGIKA PENCATATAN HISTORI (TIAP 1 JAM) =====================
function catatHistoriTiapJam() {
  const sekarang = new Date();
  const jamFormat = sekarang.toLocaleString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta'
  }).replace('.', ':'); // Hasil format rapi: "14:00"

  const historiRef = ref(db, "histori");
  const dataBaruRef = push(historiRef);
  
  // Push data terbaru ke node /histori di Firebase
  set(dataBaruRef, {
    waktu: jamFormat,
    tinggi: tinggiAirSekarang
  }).then(() => {
    console.log("Log jam-jaman berhasil disimpan:", jamFormat, "->", tinggiAirSekarang, "cm");
  });
}

// Menjalankan fungsi pencatatan otomatis setiap 1 jam sekali (3600000 milidetik)
setInterval(catatHistoriTiapJam, 3600000);


// ===================== CHARTS (BACA DARI NODE /histori) =====================
let areaChart;

function tampilkanGrafikHistori() {
  // Hanya ambil 10 data history terakhir dari Firebase biar grafik gak kepenuhan dan rapi
  const historiRef = query(ref(db, "histori"), limitToLast(10));

  onValue(historiRef, (snapshot) => {
    const labelWaktu = [];
    const seriesTinggiAir = [];

    if (snapshot.exists()) {
      snapshot.forEach((childSnapshot) => {
        const item = childSnapshot.val();
        labelWaktu.push(item.waktu);     // Dimasukkan ke sumbu X grafik (Jam)
        seriesTinggiAir.push(item.tinggi); // Dimasukkan ke sumbu Y grafik (Ketinggian Air)
      });
    }

    const areaChartOptions = {
      series: [
        {
          name: "Tinggi Air (cm)",
          data: seriesTinggiAir,
        }
      ],
      chart: {
        height: 350,
        type: "area",
        toolbar: {
          show: false,
        },
      },
      colors: ["#246dec"], // Warna biru air royal
      dataLabels: {
        enabled: true, // Memunculkan angka di tiap titik grafik, membantu banget buat screenshot laporan PKM
      },
      stroke: {
        curve: "smooth",
      },
      labels: labelWaktu,
      markers: {
        size: 5,
      },
      yaxis: {
        title: {
          text: "Ketinggian (cm)",
        },
      },
      tooltip: {
        shared: true,
        intersect: false,
      },
    };

    // Render baru jika belum ada chart, atau panggil updateOptions jika data di Firebase berubah
    if (!areaChart) {
      areaChart = new ApexCharts(
        document.querySelector("#area-chart"),
        areaChartOptions
      );
      areaChart.render();
    } else {
      areaChart.updateOptions(areaChartOptions);
    }
  });
}

// Aktifkan pemantauan grafik histori
tampilkanGrafikHistori();
