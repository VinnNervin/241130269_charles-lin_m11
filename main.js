// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyD7dMGHj4ec9apJzpekq74cX7cKmMtXqko",
  authDomain: "iot-charles.firebaseapp.com",
  databaseURL: "https://iot-charles-default-rtdb.firebaseio.com",
  projectId: "iot-charles",
  storageBucket: "iot-charles.firebasestorage.app",
  messagingSenderId: "297604305794",
  appId: "1:297604305794:web:21806930b61d901080f59b",
  measurementId: "G-GVSX52WBCZ"
};
firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.database();

function login() {
  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;

  document.getElementById("error").innerText = "";

  auth
    .signInWithEmailAndPassword(email, password)

    .catch((error) => {
      document.getElementById("error").innerText =
        "Login gagal: " + error.message;
    });
}

function logout() {
  auth.signOut();
}

auth.onAuthStateChanged((user) => {
  if (user) {
    document.getElementById("loginBox").classList.add("hidden");

    document.getElementById("dashboard").classList.remove("hidden");

    mulaiMonitoring();
  } else {
    document.getElementById("loginBox").classList.remove("hidden");

    document.getElementById("dashboard").classList.add("hidden");
  }
});

const labels = [];
const temperatureData = [];
const soilData = [];

const temperatureChart = new Chart(
  document.getElementById("temperatureChart"),
  {
    type: "line",

    data: {
      labels: labels,

      datasets: [
        {
          label: "Suhu (°C)",
          data: temperatureData,
          borderColor: "#e67e22",
          backgroundColor: "#e67e2230",
          fill: true,
          tension: 0.3,
        },
      ],
    },

    options: {
      responsive: true,
      animation: false,
    },
  });
  

const soilChart = new Chart(document.getElementById("soilChart"), {
  type: "line",

  data: {
    labels: labels,

    datasets: [
      {
        label: "Kelembaban Tanah (%)",
        data: soilData,
        borderColor: "#168b65",
        backgroundColor: "#168b6530",
        fill: true,
        tension: 0.3,
      },
    ],
  },

  options: {
    responsive: true,
    animation: false,
    scales: {
      y: {
        min: 0,
        max: 100,
      },
    },
  },
});


let monitoringStarted = false;

function setCardTheme(cardId, theme) {
  const card = document.getElementById(cardId);
  if (!card) return;

  card.className = card.className
    .split(" ")
    .filter((name) => !name.startsWith("theme-") && name !== "led-card")
    .join(" ");

  if (cardId === "ledCard") card.classList.add("led-card");
  if (theme) card.classList.add("theme-" + theme);
}

function isLedOn(value) {
  return value === true || value === 1 || value === "1" ||
    (typeof value === "string" && value.toLowerCase() === "true");
}

let currentControl = {
  mode: "auto",
  manualLed: false,
};

function updateControlStatus() {
  const status = document.getElementById("controlStatus");
  const manualControls = document.getElementById("manualControls");
  const autoButton = document.getElementById("autoModeButton");
  const manualButton = document.getElementById("manualModeButton");

  if (!status || !manualControls || !autoButton || !manualButton) return;

  const isManual = currentControl.mode === "manual";
  status.innerText = isManual
    ? "Manual aktif — LED dikontrol dashboard"
    : "Otomatis aktif — histeresis kelembaban tanah 30–40%";

  manualControls.classList.toggle("visible", isManual);
  autoButton.classList.toggle("active", !isManual);
  manualButton.classList.toggle("active", isManual);
}

function setControlMode(mode) {
  if (mode !== "auto" && mode !== "manual") return;

  db.ref("/greenhouse/control/mode").set(mode)
    .then(() => {
      currentControl.mode = mode;
      updateControlStatus();
    })
    .catch((error) => {
      document.getElementById("controlStatus").innerText =
        "Gagal mengubah mode: " + error.message;
    });
}

function setManualLed(isOn) {
  if (currentControl.mode !== "manual") {
    document.getElementById("controlStatus").innerText =
      "Aktifkan mode Manual terlebih dahulu";
    return;
  }

  db.ref("/greenhouse/control/manualLed").set(isOn)
    .then(() => {
      currentControl.manualLed = isOn;
    })
    .catch((error) => {
      document.getElementById("controlStatus").innerText =
        "Gagal mengubah LED: " + error.message;
    });
}

function mulaiMonitoring() {
  if (monitoringStarted) return;

  monitoringStarted = true;

  db.ref(".info/connected").on("value", (snapshot) => {
    const connectionStatus = document.getElementById("connectionStatus");

    if (snapshot.val() === true) {
      connectionStatus.className = "connection connected";
      connectionStatus.innerText = "Terhubung ke Firebase";
    } else {
      connectionStatus.className = "connection disconnected";
      connectionStatus.innerText = "Koneksi Firebase terputus";
    }
  });

  const sensorRef = db.ref("/greenhouse/sensors");

  sensorRef.on(
    "value",
    (snapshot) => {
      const data = snapshot.val();

      if (!data) {
        document.getElementById("connectionStatus").innerText =
          "Menunggu data sensor...";
        document.getElementById("connectionStatus").className =
          "connection waiting";
        return;
      }

      const temperature = Number(data.temperature);
      const humidity = Number(data.humidity);
      const soilMoisture = Number(data.soilMoisture);
      const lightLevel = Number(data.lightLevel);

      document.getElementById("temperature").innerText =
        Number.isFinite(temperature) ? temperature.toFixed(1) + " °C" : "-- °C";
      document.getElementById("humidity").innerText =
        Number.isFinite(humidity) ? humidity.toFixed(1) + " %" : "-- %";
      document.getElementById("soilMoisture").innerText =
        Number.isFinite(soilMoisture) ? soilMoisture.toFixed(0) + " %" : "-- %";
      document.getElementById("lightLevel").innerText =
        Number.isFinite(lightLevel) ? lightLevel.toFixed(0) + " %" : "-- %";

      let temperatureStatus;
      let temperatureTheme;

      if (temperature >= 30) {
        temperatureStatus = "Panas";
        temperatureTheme = "hot";
      } else if (temperature >= 24) {
        temperatureStatus = "Normal";
        temperatureTheme = "warm";
      } else if (Number.isFinite(temperature)) {
        temperatureStatus = "Sejuk";
        temperatureTheme = "cool";
      } else {
        temperatureStatus = "Tidak ada data";
        temperatureTheme = "neutral";
      }

      document.getElementById("temperatureStatus").innerText = temperatureStatus;
      setCardTheme("temperatureCard", temperatureTheme);

      let humidityStatus;
      let humidityTheme;

      if (humidity < 40) {
        humidityStatus = "Kering";
        humidityTheme = "dry";
      } else if (humidity <= 80) {
        humidityStatus = "Ideal";
        humidityTheme = "humid";
      } else if (Number.isFinite(humidity)) {
        humidityStatus = "Lembap";
        humidityTheme = "wet";
      } else {
        humidityStatus = "Tidak ada data";
        humidityTheme = "neutral";
      }

      document.getElementById("humidityStatus").innerText = humidityStatus;
      setCardTheme("humidityCard", humidityTheme);

      let soilStatus;
      let soilTheme;

      if (soilMoisture < 30) {
        soilStatus = "Kering";
        soilTheme = "dry";
      } else if (soilMoisture <= 70) {
        soilStatus = "Cukup";
        soilTheme = "medium";
      } else if (Number.isFinite(soilMoisture)) {
        soilStatus = "Basah";
        soilTheme = "wet";
      } else {
        soilStatus = "Tidak ada data";
        soilTheme = "neutral";
      }

      document.getElementById("soilStatus").innerText = soilStatus;
      setCardTheme("soilCard", soilTheme);

      let lightStatus;
      let lightTheme;

      if (lightLevel < 30) {
        lightStatus = "Redup";
        lightTheme = "dark";
      } else if (lightLevel <= 70) {
        lightStatus = "Cukup";
        lightTheme = "medium";
      } else if (Number.isFinite(lightLevel)) {
        lightStatus = "Terang";
        lightTheme = "bright";
      } else {
        lightStatus = "Tidak ada data";
        lightTheme = "neutral";
      }

      document.getElementById("lightStatus").innerText = lightStatus;
      setCardTheme("lightCard", lightTheme);

      const ledOn = isLedOn(data.led);
      document.getElementById("led").innerText = ledOn ? "ON" : "OFF";
      document.getElementById("ledStatus").innerText = ledOn ? "Lampu menyala" : "Lampu mati";
      setCardTheme("ledCard", ledOn ? "led-on" : "led-off");

      document.getElementById("connectionStatus").className =
        "connection connected";

      const timestamp = Number(data.timestamp);
      const date = timestamp > 1000000000000
        ? new Date(timestamp)
        : timestamp > 1000000000
          ? new Date(timestamp * 1000)
          : new Date();

      document.getElementById("lastUpdate").innerText =
        "Pembaruan terakhir: " + date.toLocaleString("id-ID");

      const label = date.toLocaleTimeString("id-ID");

      labels.push(label);
      temperatureData.push(Number.isFinite(temperature) ? temperature : null);
      soilData.push(Number.isFinite(soilMoisture) ? soilMoisture : null);

      if (labels.length > 20) {
        labels.shift();
        temperatureData.shift();
        soilData.shift();
      }

      temperatureChart.update();
      soilChart.update();
    },
    (error) => {
      const connectionStatus = document.getElementById("connectionStatus");
      connectionStatus.className = "connection disconnected";
      connectionStatus.innerText = "Gagal membaca Firebase: " + error.message;
    },
  );

  db.ref("/greenhouse/control").on("value", (snapshot) => {
    const control = snapshot.val();

    if (!control) {
      currentControl.mode = "auto";
      currentControl.manualLed = false;
      db.ref("/greenhouse/control").update({
        mode: "auto",
        manualLed: false,
      });
    } else {
      currentControl.mode = control.mode === "manual" ? "manual" : "auto";
      currentControl.manualLed = isLedOn(control.manualLed);
    }

    updateControlStatus();
  });
}


window.login = login;
window.logout = logout;
window.setControlMode = setControlMode;
window.setManualLed = setManualLed;