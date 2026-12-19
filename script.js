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
function switchTheme() {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  syncPreferences();
  persist("nometa-theme", root.dataset.theme);
}
themeToggle.addEventListener("click", (event) => {
  if (quiet() || !document.startViewTransition) return switchTheme();
  const box = themeToggle.getBoundingClientRect();
  const x = event.detail ? event.clientX : box.left + box.width / 2;
  const y = event.detail ? event.clientY : box.top + box.height / 2;
  root.style.setProperty("--reveal-from", x + "px " + y + "px");
  document.startViewTransition(switchTheme);
});
motionToggle.addEventListener("click", () => {
  const paused = root.classList.toggle("paused");
  syncPreferences();
  if (paused) {
    document.querySelectorAll(".burst").forEach((el) => el.remove());
    for (const el of [before, after])
      el.getAnimations().forEach((a) => a.cancel());
  }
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
  const output = button.querySelector("span") || button;
  const label = output.textContent.trim();
  let reset;
  button.addEventListener("click", async () => {
    const text = getText();
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(text);
      output.textContent = "Скопировано!";
      const r = button.getBoundingClientRect();
      sparkle(r.left + r.width / 2, r.top + r.height / 2, 94);
    } catch {
      // Give users a manual copy option when the browser blocks the clipboard.
      window.prompt("Скопируй текст", text);
    }
    reset = setTimeout(() => (output.textContent = label), 2200);
  });
}
addCopy("copyCurrent", () => after.innerText);
addCopy("copyExample", () => document.querySelector("#formulaText").innerText);
addCopy("share", () => document.querySelector('link[rel="canonical"]').href);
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

// Stars use a stable seed so the sky does not jump on reload or theme changes.
const stars = document.createDocumentFragment();
let seed = 28;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
for (let i = 0; i < 155; i++) {
  const dot = document.createElement("i");
  const size = i < 10 ? 2.4 : random() * 1.65 + 0.5;
  const x = random() * 100,
    y = random() * 100;
  if (i < 10) dot.className = "flare";
  dot.style.cssText =
    "left:" +
    x +
    "%;top:" +
    y +
    "%;width:" +
    size +
    "px;height:" +
    size +
    "px;opacity:" +
    (random() * 0.55 + 0.1) +
    ";animation-delay:" +
    -random() * 8 +
    "s";
  stars.append(dot);
}
document.querySelector(".dust").append(stars);
document
  .querySelectorAll(".principle-card,.comparison-panel,.chat")
  .forEach((card) => {
    card.addEventListener("pointermove", (event) => {
      if (quiet() || event.pointerType !== "mouse") return;
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width,
        y = (event.clientY - rect.top) / rect.height;
      card.style.setProperty("--x", x * 100 + "%");
      card.style.setProperty("--y", y * 100 + "%");
      card.style.setProperty("--rx", (0.5 - y) * 5 + "deg");
      card.style.setProperty("--ry", (x - 0.5) * 5 + "deg");
    });
  });

// A short burst is tied to a successful action, never to ordinary pointer movement.
function sparkle(x, y, radius) {
  if (quiet()) return;
  const burst = document.createElement("div");
  burst.className = "burst";
  burst.setAttribute("aria-hidden", "true");
  burst.style.left = x + "px";
  burst.style.top = y + "px";
  for (let i = 0; i < 14; i++) {
    const star = document.createElement("i");
    const angle = (i * 2 * Math.PI) / 14 + Math.random() * 0.26;
    const distance = radius * (0.48 + Math.random() * 0.52);
    star.style.setProperty("--tx", Math.cos(angle) * distance + "px");
    star.style.setProperty("--ty", Math.sin(angle) * distance + "px");
    star.style.animationDelay = Math.random() * 95 + "ms";
    burst.append(star);
  }
  document.body.append(burst);
  setTimeout(() => burst.remove(), 1000);
}
document
  .querySelector(".stage")
  .addEventListener("click", (e) => sparkle(e.clientX, e.clientY, 138));
