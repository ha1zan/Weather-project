const $ = id => document.getElementById(id);
const GEO = "https://geocoding-api.open-meteo.com/v1/search";
const API = "https://api.open-meteo.com/v1/forecast";

// код погоды -> [описание, иконка]
const W = {
  0: ["Ясно", "☀️"], 1: ["Малооблачно", "🌤️"], 2: ["Облачно с прояснениями", "⛅"], 3: ["Пасмурно", "☁️"],
  45: ["Туман", "🌫️"], 48: ["Туман", "🌫️"], 51: ["Морось", "🌦️"], 53: ["Морось", "🌦️"], 55: ["Сильная морось", "🌧️"],
  61: ["Небольшой дождь", "🌦️"], 63: ["Дождь", "🌧️"], 65: ["Сильный дождь", "🌧️"],
  71: ["Небольшой снег", "🌨️"], 73: ["Снег", "❄️"], 75: ["Сильный снег", "❄️"], 77: ["Снежная крупа", "❄️"],
  80: ["Ливень", "🌦️"], 81: ["Сильный ливень", "🌧️"], 82: ["Очень сильный ливень", "⛈️"],
  85: ["Снегопад", "🌨️"], 86: ["Сильный снегопад", "🌨️"], 95: ["Гроза", "⛈️"], 96: ["Гроза с градом", "⛈️"], 99: ["Гроза с градом", "⛈️"]
};
const w = c => W[c] || ["Нет данных", "❓"];

let city = JSON.parse(localStorage.city || '{"name":"Бишкек","country":"Кыргызстан","lat":42.8746,"lon":74.5698}');
let unit = localStorage.unit || "celsius";

const msg = (t, err) => { $("message").textContent = t; $("message").className = "message" + (err ? " error" : ""); };
const fmt = (d, o) => new Date(d).toLocaleDateString("ru-RU", o);

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw Error();
  return r.json();
}

async function loadWeather() {
  msg("Загрузка...");
  $("weather").className = "hidden";
  try {
    const d = await getJSON(`${API}?latitude=${city.lat}&longitude=${city.lon}&timezone=auto&forecast_days=7&wind_speed_unit=ms&temperature_unit=${unit}` +
      "&current=temperature_2m,apparent_temperature,relative_humidity_2m,pressure_msl,wind_speed_10m,weather_code" +
      "&hourly=temperature_2m,weather_code" +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max");
    show(d);
    msg("");
    $("weather").className = "";
  } catch {
    msg("Не удалось загрузить погоду. Проверьте интернет.", true);
  }
}

function show(d) {
  const s = unit == "celsius" ? "°C" : "°F", c = d.current, r = x => Math.round(x);

  $("cityName").textContent = city.name + (city.country ? ", " + city.country : "");
  $("dateText").textContent = fmt(Date.now(), { weekday: "long", day: "numeric", month: "long" });
  $("mainIcon").textContent = w(c.weather_code)[1];
  $("mainTemp").textContent = r(c.temperature_2m) + s;
  $("description").textContent = w(c.weather_code)[0];
  $("feels").textContent = r(c.apparent_temperature) + s;
  $("humidity").textContent = c.relative_humidity_2m + "%";
  $("wind").textContent = c.wind_speed_10m + " м/с";
  $("pressure").textContent = r(c.pressure_msl * 0.75) + " мм";

  const h = d.hourly, from = Math.max(0, h.time.findIndex(t => t >= c.time));
  $("hourly").innerHTML = h.time.slice(from, from + 24).map((t, i) =>
    `<div class="hour"><div class="gray">${t.slice(11, 16)}</div><div>${w(h.weather_code[from + i])[1]}</div><b>${r(h.temperature_2m[from + i])}°</b></div>`
  ).join("");

  const k = d.daily;
  $("daily").innerHTML = k.time.map((t, i) =>
    `<div class="day"><span>${fmt(t, { weekday: "short", day: "numeric", month: "short" })}</span><span>${w(k.weather_code[i])[1]}</span>` +
    `<span class="mid gray">${w(k.weather_code[i])[0]}, дождь ${k.precipitation_probability_max[i] || 0}%</span>` +
    `<span class="right"><b>${r(k.temperature_2m_max[i])}°</b> / ${r(k.temperature_2m_min[i])}°</span></div>`
  ).join("");
}

function setCity(name, country, lat, lon) {
  city = { name, country, lat, lon };
  localStorage.city = JSON.stringify(city);
  loadWeather();
}

// один запрос к геокодеру на нужном языке
async function findCity(name, lang) {
  const d = await getJSON(`${GEO}?name=${encodeURIComponent(name)}&count=10&language=${lang}&format=json`);
  return d.results || [];
}

async function search() {
  const input = $("cityInput").value.trim();
  if (!input) return msg("Введите название города", true);
  msg("Ищем город...");

  // "Москва, Россия" -> ищем "Москва", а "Россия" используем как подсказку
  const [name, ...rest] = input.split(",").map(s => s.trim());
  const hint = rest.join(" ").toLowerCase();

  try {
    let res = await findCity(name, "ru");
    if (!res.length) res = await findCity(name, "en"); // запасной вариант

    if (hint) {
      const f = res.filter(c => [c.country, c.admin1].join(" ").toLowerCase().includes(hint));
      if (f.length) res = f;
    }
    if (!res.length) return msg("Город не найден", true);

    $("cityInput").value = "";
    const c = res[0];
    setCity(c.name, c.country || "", c.latitude, c.longitude);
  } catch {
    msg("Ошибка при поиске города. Проверьте интернет.", true);
  }
}

$("searchBtn").onclick = search;
$("cityInput").addEventListener("keydown", e => {
  if (e.key === "Enter") search();
});

$("geoBtn").onclick = () => {
  if (!navigator.geolocation) return msg("Геолокация не поддерживается", true);
  msg("Определяем местоположение...");
  navigator.geolocation.getCurrentPosition(
    p => setCity("Моё местоположение", "", p.coords.latitude, p.coords.longitude),
    () => msg("Нет доступа к геолокации", true));
};

$("unitBtn").onclick = () => {
  unit = unit == "celsius" ? "fahrenheit" : "celsius";
  localStorage.unit = unit;
  $("unitBtn").textContent = unit == "celsius" ? "°C" : "°F";
  loadWeather();
};

$("unitBtn").textContent = unit == "celsius" ? "°C" : "°F";
loadWeather();
