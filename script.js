"use strict";

const root = document.documentElement;
const themeToggle = document.querySelector("#themeToggle");
const motionToggle = document.querySelector("#motionToggle");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
function quiet() {
  return motion.matches || root.classList.contains("paused");
}
function syncPreferences() {
  const dark = root.dataset.theme === "dark";
  const paused = root.classList.contains("paused");
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(
    root,
  )
    .getPropertyValue("--paper")
    .trim();
  themeToggle.setAttribute("aria-pressed", String(dark));
  themeToggle.title = dark ? "Включить светлую тему" : "Включить тёмную тему";
  motionToggle.setAttribute("aria-pressed", String(paused));
  motionToggle.title = paused
    ? "Продолжить анимацию"
    : "Поставить анимацию на паузу";
}
function persist(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Preferences still apply in this tab. */
  }
}
syncPreferences();
themeToggle.addEventListener("click", () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  syncPreferences();
  persist("nometa-theme", root.dataset.theme);
});
motionToggle.addEventListener("click", () => {
  const paused = root.classList.toggle("paused");
  syncPreferences();
  persist("nometa-pause", String(paused));
});

const toggle = document.querySelector("#menuToggle");
const menu = document.querySelector("#mobileMenu");
function setMenu(open) {
  menu.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
}
toggle.addEventListener("click", () => setMenu(menu.hidden));
document.addEventListener("click", (e) => {
  if (!menu.hidden && !toggle.contains(e.target)) setMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !menu.hidden) {
    setMenu(false);
    toggle.focus();
  }
});
window.addEventListener("resize", () => {
  if (window.innerWidth > 760 && !menu.hidden) setMenu(false);
});

const chatButton = document.querySelector("#simplify");
const dialogues = document.querySelectorAll(".dialogue");
chatButton.addEventListener("click", () => {
  const short = dialogues[0].getAttribute("aria-hidden") !== "true";
  dialogues[0].setAttribute("aria-hidden", String(short));
  dialogues[1].setAttribute("aria-hidden", String(!short));
  chatButton.textContent = short ? "Показать исходный диалог" : "Сразу к сути";
  document.querySelector("#chatCount").textContent = short
    ? "2 сообщения"
    : "4 сообщения";
});

const before = document.querySelector("#beforeText");
const after = document.querySelector("#afterText");
const counter = document.querySelector("#exampleCounter");
const topics = document.querySelectorAll(".topics button");
const board = document.querySelector(".examples-board");
const samples = [
  { bad: before.innerText, good: after.innerText },
  {
    bad: "Можно спросить про домашку?",
    good: "Привет! Запутался в третьей задаче по геометрии. Как понять, какие углы в этих треугольниках равны?",
  },
  {
    bad: "У тебя есть минутка?",
    good: "Привет! Хочу обсудить наш макет до показа. Сможешь созвониться сегодня в 16:00 на десять минут?",
  },
  {
    bad: "Ты разбираешься в приложениях?",
    good: "Привет! После обновления приложения на Android пропали уведомления. В настройках телефона они включены. Что ещё проверить?",
  },
];
let current = 0;
function showSample(index) {
  current = (index + samples.length) % samples.length;
  before.textContent = samples[current].bad;
  after.textContent = samples[current].good;
  topics.forEach((button, i) =>
    button.setAttribute("aria-pressed", String(i === current)),
  );
  counter.textContent = [current + 1, samples.length]
    .map((n) => String(n).padStart(2, "0"))
    .join(" / ");
  if (!quiet()) {
    for (const node of [before, after])
      node.animate(
        [
          { opacity: 0, transform: "translateY(10px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 300 },
      );
  }
  document.querySelector("#copyCurrent").textContent = "Скопировать вопрос";
}
topics.forEach((button, i) =>
  button.addEventListener("click", () => showSample(i)),
);
document
  .querySelector("#prevExample")
  .addEventListener("click", () => showSample(current - 1));
document
  .querySelector("#nextExample")
  .addEventListener("click", () => showSample(current + 1));
board.addEventListener("keydown", (e) => {
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    !["ArrowLeft", "ArrowRight"].includes(e.key)
  )
    return;
  e.preventDefault();
  showSample(current + (e.key === "ArrowLeft" ? -1 : 1));
  if (e.target.closest(".topics")) topics[current].focus();
});
const panels = board.querySelector(".board-grid");
let swipeStart;
panels.addEventListener(
  "touchstart",
  (e) => {
    swipeStart = e.touches.length === 1 ? e.touches[0] : null;
  },
  { passive: true },
);
panels.addEventListener(
  "touchend",
  (e) => {
    if (!swipeStart) return;
    const dx = e.changedTouches[0].clientX - swipeStart.clientX;
    const dy = e.changedTouches[0].clientY - swipeStart.clientY;
    swipeStart = null;
    if (Math.abs(dx) > Math.max(50, Math.abs(dy) * 1.5))
      showSample(current + (dx < 0 ? 1 : -1));
  },
  { passive: true },
);

function addCopy(id, getText) {
  const button = document.getElementById(id);
  const label = button.textContent.trim();
  let reset;
  button.addEventListener("click", async () => {
    const text = getText();
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "Скопировано!";
    } catch {
      // Give users a manual copy option when the browser blocks the clipboard.
      window.prompt("Скопируй текст", text);
    }
    reset = setTimeout(() => (button.textContent = label), 2200);
  });
}
addCopy("copyCurrent", () => after.innerText);
addCopy("copyExample", () => document.querySelector("#formulaText").innerText);
addCopy("copyLink", () => document.querySelector('link[rel="canonical"]').href);
document.querySelector("#year").textContent = new Date().getFullYear();

if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.07 },
  );
  document
    .querySelectorAll(".reveal")
    .forEach((node) => observer.observe(node));
  const navigation = document.querySelectorAll(".desktop-nav a");
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const link = document.querySelector(
          '.desktop-nav a[href="#' + entry.target.id + '"]',
        );
        if (entry.isIntersecting) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
    },
    { rootMargin: "-28% 0px -71% 0px" },
  );
  navigation.forEach((a) =>
    sectionObserver.observe(document.querySelector(a.hash)),
  );
}
const mascot = document.querySelector(".mascot");
mascot.addEventListener("pointermove", (event) => {
  if (quiet() || event.pointerType !== "mouse") return;
  const rect = mascot.getBoundingClientRect();
  const tilt = (event.clientX - rect.left) / rect.width - 0.5;
  mascot.style.transform = "rotate(" + tilt * 10 + "deg) scale(1.04)";
});
mascot.addEventListener("pointerleave", () => (mascot.style.transform = ""));
