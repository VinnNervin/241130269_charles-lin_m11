#include <WiFi.h>
#include <Firebase_ESP_Client.h>
#include <DHT.h>
#include <time.h>

// ===================================
// KONFIGURASI WIFI
// ===================================
#define WIFI_SSID "Wokwi-GUEST"
#define WIFI_PASSWORD ""

// ===================================
// KONFIGURASI FIREBASE
// ===================================
#define API_KEY "AIzaSyD7dMGHj4ec9apJzpekq74cX7cKmMtXqko"
#define DATABASE_URL "https://iot-charles-default-rtdb.firebaseio.com"

// Email dan password Firebase Authentication
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "123456"

// ===================================
// KONFIGURASI PIN ESP32
// ===================================
#define DHTPIN 23
#define DHTTYPE DHT22

#define LDR_PIN 34
#define SOIL_PIN 35
#define LED_PIN 18

DHT dht(DHTPIN, DHTTYPE);

// ===================================
// OBJEK FIREBASE
// ===================================
FirebaseData fbdo;
FirebaseAuth auth;
FirebaseConfig config;

// ===================================
// VARIABEL
// ===================================
unsigned long previousMillis = 0;
const unsigned long interval = 5000;

float temperature = 0;
float humidity = 0;
int lightLevel = 0;
int soilMoisture = 0;
bool ledStatus = false;

bool manualMode = false;
bool manualLed = false;
unsigned long previousControlMillis = 0;
const unsigned long controlInterval = 250;

// ===================================
// KONEKSI WIFI
// ===================================
void connectWiFi() {
  Serial.println();
  Serial.print("Menghubungkan WiFi");

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();
  Serial.println("WiFi berhasil terhubung!");
  Serial.print("IP Address: ");
  Serial.println(WiFi.localIP());
}

// ===================================
// MEMBACA SENSOR
// ===================================
void bacaDanKirimData() {

  // Membaca DHT22
  float temp = dht.readTemperature();
  float hum = dht.readHumidity();

  if (isnan(temp) || isnan(hum)) {
    Serial.println("Gagal membaca DHT22!");
    return;
  }

  temperature = temp;
  humidity = hum;

  // Membaca sensor LDR
  int rawLDR = analogRead(LDR_PIN);

  lightLevel = map(rawLDR, 0, 4095, 0, 100);
  lightLevel = constrain(lightLevel, 0, 100);

  // Membaca sensor kelembaban tanah
  int rawSoil = analogRead(SOIL_PIN);

  soilMoisture = map(rawSoil, 0, 4095, 0, 100);
  soilMoisture = constrain(soilMoisture, 0, 100);

  // =================================
  // KONTROL LED OTOMATIS / MANUAL
  // =================================
  kontrolLED();

  digitalWrite(LED_PIN, ledStatus ? HIGH : LOW);

  // =================================
  // MEMBUAT TIMESTAMP
  // =================================
  time_t now = time(nullptr);

  // Fallback jika NTP belum berhasil
  if (now < 1000000000) {
    now = millis() / 1000;
  }

  // =================================
  // MENAMPILKAN DATA SERIAL
  // =================================
  Serial.println("\n===== SMART GREENHOUSE =====");

  Serial.print("Suhu: ");
  Serial.print(temperature);
  Serial.println(" °C");

  Serial.print("Kelembaban Udara: ");
  Serial.print(humidity);
  Serial.println(" %");

  Serial.print("Cahaya: ");
  Serial.print(lightLevel);
  Serial.println(" %");

  Serial.print("Kelembaban Tanah: ");
  Serial.print(soilMoisture);
  Serial.println(" %");

  Serial.print("Status LED: ");
  Serial.println(ledStatus ? "ON" : "OFF");

  // =================================
  // MENGIRIM DATA KE FIREBASE
  // =================================
  if (Firebase.ready()) {

    FirebaseJson json;

    json.set("temperature", temperature);
    json.set("humidity", humidity);
    json.set("lightLevel", lightLevel);
    json.set("soilMoisture", soilMoisture);
    json.set("led", ledStatus);
    json.set("timestamp", (long long)now);

    if (Firebase.RTDB.setJSON(
          &fbdo,
          "/greenhouse/sensors",
          &json)) {

      Serial.println("Status Firebase: DATA TERKIRIM!");

    } else {

      Serial.println("Gagal mengirim data:");
      Serial.println(fbdo.errorReason());

    }

  } else {
    Serial.println("Firebase belum siap.");
  }
}

// Membaca kontrol dashboard dari Firebase
void bacaKontrolFirebase() {
  if (!Firebase.ready()) return;

  if (Firebase.RTDB.getString(&fbdo, "/greenhouse/control/mode")) {
    String mode = fbdo.stringData();
    mode.toLowerCase();

    if (mode == "manual") {
      manualMode = true;
    } else if (mode == "auto") {
      manualMode = false;
    }
  }

  if (Firebase.RTDB.getBool(&fbdo, "/greenhouse/control/manualLed")) {
    manualLed = fbdo.boolData();
  }
}

// Mode otomatis: on di bawah 30%, tetap sesuai keadaan pada 30-40%, off di atas 40%
void kontrolLED() {
  if (manualMode) {
    ledStatus = manualLed;
  } else {
    if (soilMoisture < 30) {
      ledStatus = true;
    } else if (soilMoisture > 40) {
      ledStatus = false;
    }
  }

  digitalWrite(LED_PIN, ledStatus ? HIGH : LOW);
}

// ===================================
// SETUP
// ===================================
void setup() {

  Serial.begin(115200);

  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  dht.begin();

  analogReadResolution(12);

  connectWiFi();

  // Sinkronisasi waktu
  configTime(0, 0, "pool.ntp.org", "time.google.com");

  // Konfigurasi Firebase
  config.api_key = API_KEY;
  config.database_url = DATABASE_URL;

  auth.user.email = USER_EMAIL;
  auth.user.password = USER_PASSWORD;

  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);

  // Inisialisasi nilai kontrol Firebase
  if (!Firebase.RTDB.getString(&fbdo, "/greenhouse/control/mode")) {
    Firebase.RTDB.setString(&fbdo, "/greenhouse/control/mode", "auto");
  }

  if (!Firebase.RTDB.getBool(&fbdo, "/greenhouse/control/manualLed")) {
    Firebase.RTDB.setBool(&fbdo, "/greenhouse/control/manualLed", false);
  }

  bacaKontrolFirebase();

  Serial.println("Smart Greenhouse dimulai!");
}

// ===================================
// LOOP
// ===================================
void loop() {

  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  unsigned long currentMillis = millis();

  if (currentMillis - previousMillis >= interval) {

    previousMillis = currentMillis;

    bacaDanKirimData();

  }

  // Pembacaan kontrol manual dari Firebase
  if (millis() - previousControlMillis >= controlInterval) {
    previousControlMillis = millis();
    bacaKontrolFirebase();
    kontrolLED();
  }
}
