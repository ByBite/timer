const units = ["days", "hours", "minutes", "seconds"];
const cards = new Map(
  units.map((unit) => [unit, document.querySelector(`[data-unit="${unit}"]`)])
);

const setup = document.querySelector("#setup");
const stage = document.querySelector("#stage");
const form = document.querySelector("#timer-form");
const error = document.querySelector("#form-error");
const backButton = document.querySelector("#back-button");
const title = document.querySelector("#timer-title");
const finishNotice = document.querySelector("#finish-notice");
const titleInput = document.querySelector("#title");
const targetDate = document.querySelector("#target-date");
const modeInputs = [...document.querySelectorAll('input[name="mode"]')];
const themeInputs = [...document.querySelectorAll('input[name="theme"]')];
const backgroundInputs = [...document.querySelectorAll('input[name="background"]')];
const fullscreenInput = document.querySelector("#fullscreen");
const hoursInput = document.querySelector("#hours");
const minutesInput = document.querySelector("#minutes");
const secondsInput = document.querySelector("#seconds");

let endTime = 0;
let timerId = 0;
let finished = false;
let isRouting = false;
let notificationPermissionAsked = false;

function pad(value, size = 2) {
  return String(value).padStart(size, "0");
}

function clampNumber(value, min, max) {
  const number = Number.parseInt(value, 10);

  if (Number.isNaN(number)) {
    return min;
  }

  return Math.min(Math.max(number, min), max);
}

function getSelectedMode() {
  return document.querySelector('input[name="mode"]:checked').value;
}

function getSelectedTheme() {
  return document.querySelector('input[name="theme"]:checked').value;
}

function getSelectedBackground() {
  return document.querySelector('input[name="background"]:checked').value;
}

function setMode(mode) {
  document.querySelectorAll("[data-panel]").forEach((panel) => {
    panel.classList.toggle("is-active", panel.dataset.panel === mode);
  });
}

function setTheme(theme, background) {
  document.body.className = `theme-${theme} bg-${background}`;
}

function openTimerRoute() {
  isRouting = true;
  window.location.hash = "timer";
  window.setTimeout(() => {
    isRouting = false;
  }, 0);
}

function showTimerView() {
  setup.hidden = true;
  stage.hidden = false;
  stage.scrollIntoView({ block: "start" });
  window.scrollTo({ top: 0, left: 0, behavior: "instant" });
}

function showSetupView() {
  setup.hidden = false;
  stage.hidden = true;
  stage.classList.remove("is-finished");
  finishNotice.classList.remove("is-visible");
  finishNotice.textContent = "";
  window.scrollTo({ top: 0, left: 0, behavior: "instant" });
}

function getTimerName() {
  return titleInput.value.trim() || "Timer";
}

function requestNotificationPermission() {
  if (!("Notification" in window) || notificationPermissionAsked || Notification.permission !== "default") {
    return;
  }

  notificationPermissionAsked = true;
  const permissionRequest = Notification.requestPermission();

  if (permissionRequest && typeof permissionRequest.catch === "function") {
    permissionRequest.catch(() => {});
  }
}

function notifyFinished() {
  const name = getTimerName();
  finishNotice.textContent = `${name} zakończony`;
  finishNotice.classList.add("is-visible");

  if ("Notification" in window && Notification.permission === "granted") {
    new Notification("Timer zakończony", {
      body: `${name} dobiegł końca.`,
      silent: false,
    });
  }
}

function setDefaultDate() {
  const defaultDate = new Date(Date.now() + 60 * 60 * 1000);
  defaultDate.setSeconds(0, 0);
  targetDate.value = formatLocalDate(defaultDate);
}

function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function readDurationMs() {
  const hours = clampNumber(hoursInput.value, 0, 999);
  const minutes = clampNumber(minutesInput.value, 0, 59);
  const seconds = clampNumber(secondsInput.value, 0, 59);

  hoursInput.value = hours;
  minutesInput.value = minutes;
  secondsInput.value = seconds;

  return ((hours * 60 * 60) + (minutes * 60) + seconds) * 1000;
}

function readTargetTime() {
  if (getSelectedMode() === "date") {
    return new Date(targetDate.value).getTime();
  }

  return Date.now() + readDurationMs();
}

function readParts(msLeft) {
  const totalSeconds = Math.max(0, Math.ceil(msLeft / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    days: pad(days, days > 99 ? String(days).length : 2),
    hours: pad(hours),
    minutes: pad(minutes),
    seconds: pad(seconds),
  };
}

function setFaceValue(face, value) {
  face.querySelector(".digit").textContent = value;
}

function setStaticValue(card, value) {
  setFaceValue(card.querySelector(".card-top"), value);
  setFaceValue(card.querySelector(".card-bottom"), value);
  setFaceValue(card.querySelector(".flip-top"), value);
  setFaceValue(card.querySelector(".flip-bottom"), value);
  card.dataset.value = value;
  card.dataset.nextValue = value;
}

function flipTo(card, nextValue) {
  const currentValue = card.dataset.value;

  if (currentValue === nextValue || card.dataset.nextValue === nextValue) {
    return;
  }

  card.dataset.nextValue = nextValue;

  const top = card.querySelector(".card-top");
  const bottom = card.querySelector(".card-bottom");
  const flipTop = card.querySelector(".flip-top");
  const flipBottom = card.querySelector(".flip-bottom");

  setFaceValue(top, currentValue);
  setFaceValue(bottom, currentValue);
  setFaceValue(flipTop, currentValue);
  setFaceValue(flipBottom, nextValue);

  card.classList.remove("flipping");
  void card.offsetWidth;
  card.classList.add("flipping");

  window.setTimeout(() => {
    setFaceValue(top, nextValue);
  }, 360);

  window.setTimeout(() => {
    setFaceValue(top, nextValue);
    setFaceValue(bottom, nextValue);
    setFaceValue(flipTop, nextValue);
    setFaceValue(flipBottom, nextValue);
    card.dataset.value = nextValue;
    card.dataset.nextValue = nextValue;
    card.classList.remove("flipping");
  }, 760);
}

function render(animated = true) {
  const msLeft = endTime - Date.now();
  const parts = readParts(msLeft);

  units.forEach((unit) => {
    const card = cards.get(unit);

    if (!card.dataset.value || !animated) {
      setStaticValue(card, parts[unit]);
      return;
    }

    flipTo(card, parts[unit]);
  });

  if (msLeft <= 0 && !finished) {
    finished = true;
    stage.classList.add("is-finished");
    notifyFinished();
    window.clearTimeout(timerId);
  }
}

function scheduleTick() {
  render();

  if (finished) {
    return;
  }

  const now = new Date();
  const delay = 1000 - now.getMilliseconds() + 20;
  timerId = window.setTimeout(scheduleTick, delay);
}

function startTimer(event) {
  event.preventDefault();
  error.textContent = "";

  const selectedEndTime = readTargetTime();

  if (!Number.isFinite(selectedEndTime) || selectedEndTime <= Date.now()) {
    error.textContent = getSelectedMode() === "date"
      ? "Wybierz przyszłą datę i godzinę."
      : "Ustaw czas większy niż zero.";
    return;
  }

  setTheme(getSelectedTheme(), getSelectedBackground());
  requestNotificationPermission();
  endTime = selectedEndTime;
  finished = false;
  stage.classList.remove("is-finished");
  finishNotice.classList.remove("is-visible");
  finishNotice.textContent = "";
  title.textContent = titleInput.value.trim();
  showTimerView();
  openTimerRoute();
  units.forEach((unit) => cards.get(unit).removeAttribute("data-value"));
  render(false);
  scheduleTick();

  if (fullscreenInput.checked && stage.requestFullscreen) {
    stage.requestFullscreen().catch(() => {});
  }
}

function resetTimer() {
  window.clearTimeout(timerId);
  showSetupView();

  if (window.location.hash === "#timer") {
    history.pushState("", document.title, window.location.pathname + window.location.search);
  }

  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
}

modeInputs.forEach((input) => {
  input.addEventListener("change", () => setMode(input.value));
});

themeInputs.forEach((input) => {
  input.addEventListener("change", () => setTheme(getSelectedTheme(), getSelectedBackground()));
});

backgroundInputs.forEach((input) => {
  input.addEventListener("change", () => setTheme(getSelectedTheme(), getSelectedBackground()));
});

form.addEventListener("submit", startTimer);
backButton.addEventListener("click", resetTimer);

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !stage.hidden) {
    resetTimer();
  }
});

window.addEventListener("hashchange", () => {
  if (isRouting) {
    return;
  }

  if (window.location.hash !== "#timer" && !stage.hidden) {
    resetTimer();
  }
});

setDefaultDate();
setMode(getSelectedMode());
setTheme(getSelectedTheme(), getSelectedBackground());

if (window.location.hash === "#timer") {
  history.replaceState("", document.title, window.location.pathname + window.location.search);
}
