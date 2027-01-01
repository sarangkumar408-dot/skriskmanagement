/*!
 * SK Risk Management festival themes.
 * Festival dates and midnight boundaries use Asia/Kolkata.
 */
(function () {
  "use strict";

  var TIMEZONE = "Asia/Kolkata";
  var DEFAULT_DURATION_DAYS = 7;
  var IST_OFFSET_MS = 330 * 60 * 1000;
  var PRESETS = [
    { slug: "new-year", name: "New Year", decoration: "sparks", animation: "fireworks", priority: 60, greeting: "Happy New Year {{year}}", colors: { headerBg: "#08182d", headerBorder: "#d8bd75", accent1: "#f7dfa3", accent2: "#c9a45c", greetingColor: "#f7dfa3" } },
    { slug: "sankranti", name: "Sankranti / Pongal", decoration: "kites", animation: "gentle", priority: 40, greeting: "Happy Sankranti & Pongal", colors: { accent1: "#f59e0b", accent2: "#ef4444" } },
    { slug: "republic-day", name: "Republic Day", decoration: "tricolor", animation: "gentle", priority: 70, greeting: "Happy Republic Day", colors: { accent1: "#ff9933", accent2: "#138808" } },
    { slug: "maha-shivaratri", name: "Maha Shivaratri", decoration: "flowers", animation: "gentle", priority: 45, greeting: "Maha Shivaratri", colors: { accent1: "#138808", accent2: "#b7791f" } },
    { slug: "holi", name: "Holi", decoration: "colors", animation: "sparkles", priority: 55, greeting: "Happy Holi", colors: { accent1: "#ec4899", accent2: "#f59e0b" } },
    { slug: "ugadi", name: "Ugadi", decoration: "mango", animation: "gentle", priority: 45, greeting: "Ugadi Shubhakankshalu", colors: { accent1: "#138808", accent2: "#f59e0b" } },
    { slug: "eid-al-fitr", name: "Eid al-Fitr", decoration: "crescent", animation: "gentle", priority: 55, greeting: "Eid Mubarak", colors: { accent1: "#c9a45c", accent2: "#1769aa" } },
    { slug: "ram-navami", name: "Ram Navami", decoration: "mango", animation: "gentle", priority: 45, greeting: "Ram Navami", colors: { accent1: "#ff9933", accent2: "#138808" } },
    { slug: "good-friday", name: "Good Friday", decoration: "flowers", animation: "none", priority: 30, greeting: "Good Friday", colors: { accent1: "#64748b", accent2: "#10243a" } },
    { slug: "easter", name: "Easter", decoration: "flowers", animation: "gentle", priority: 40, greeting: "Happy Easter", colors: { accent1: "#84cc16", accent2: "#f59e0b" } },
    { slug: "independence-day", name: "Independence Day", decoration: "tricolor", animation: "gentle", priority: 70, greeting: "Happy Independence Day", colors: { accent1: "#ff9933", accent2: "#138808" } },
    { slug: "ganesh-chaturthi", name: "Ganesh Chaturthi", decoration: "flowers", animation: "gentle", priority: 50, greeting: "Ganpati Bappa Morya", colors: { accent1: "#f59e0b", accent2: "#b7791f" } },
    { slug: "dussehra", name: "Dussehra", decoration: "colors", animation: "gentle", priority: 50, greeting: "Happy Dussehra", colors: { accent1: "#ef4444", accent2: "#f59e0b" } },
    { slug: "diwali", name: "Diwali", decoration: "diyas", animation: "sparkles", priority: 65, greeting: "Happy Diwali", colors: { accent1: "#f59e0b", accent2: "#b7791f" } },
    { slug: "christmas", name: "Christmas", decoration: "snowflakes", animation: "gentle", priority: 50, greeting: "Merry Christmas", colors: { accent1: "#c9a45c", accent2: "#1769aa" } },
    { slug: "custom", name: "Other / custom occasion", decoration: "sparks", animation: "gentle", priority: 0, greeting: "", colors: { accent1: "#c9a45c", accent2: "#1769aa" } }
  ];
  var PRESET_BY_SLUG = {};
  PRESETS.forEach(function (preset) { PRESET_BY_SLUG[preset.slug] = preset; });

  function istParts(instant) {
    var parts = {};
    new Intl.DateTimeFormat("en-US", {
      timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(instant).forEach(function (part) { parts[part.type] = part.value; });
    return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
  }

  function istMidnight(year, month, day) {
    return new Date(Date.UTC(year, month - 1, day) - IST_OFFSET_MS);
  }

  function addCalendarDays(date, days) {
    var parts = istParts(date);
    return istMidnight(parts.year, parts.month, parts.day + days);
  }

  function dateString(date) {
    var parts = istParts(date);
    return parts.year + "-" + String(parts.month).padStart(2, "0") + "-" + String(parts.day).padStart(2, "0");
  }

  function safeColor(value, fallback) {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  }

  function safeDecorationUrl(value) {
    if (!value || !window.SK_SUPABASE_CONFIG || !window.SK_SUPABASE_CONFIG.url) return "";
    try {
      var url = new URL(value);
      var projectUrl = new URL(window.SK_SUPABASE_CONFIG.url);
      return url.protocol === "https:" && url.origin === projectUrl.origin ? url.href : "";
    } catch (error) {
      return "";
    }
  }

  function normalizeRows(rows) {
    return (rows || []).map(function (row) {
      var from = new Date(row.active_from);
      var until = new Date(row.active_until);
      if (!row.enabled || !row.slug || isNaN(from.getTime()) || isNaN(until.getTime()) || until <= from) return null;
      var preset = PRESET_BY_SLUG[row.slug] || PRESET_BY_SLUG.custom;
      var theme = row.theme_config || {};
      var colors = theme.colors || {};
      return {
        id: "calendar:" + row.id,
        slug: row.slug,
        name: row.name || preset.name,
        source: "calendar",
        activeFrom: from,
        activeUntil: until,
        durationDays: Number(row.duration_days) || DEFAULT_DURATION_DAYS,
        priority: Number(row.priority) || 0,
        enabled: true,
        greeting: (row.greeting || preset.greeting || "").replace(/\{\{year\}\}/g, String(istParts(from).year)),
        decoration: row.decoration || preset.decoration,
        animation: row.animation || preset.animation,
        colors: {
          headerBg: safeColor(colors.headerBg, preset.colors.headerBg || "#ffffff"),
          headerBorder: safeColor(colors.headerBorder, preset.colors.headerBorder || "#e4eaf2"),
          accent1: safeColor(colors.accent1, preset.colors.accent1),
          accent2: safeColor(colors.accent2, preset.colors.accent2),
          greetingColor: safeColor(colors.greetingColor, preset.colors.greetingColor || "#10243a")
        },
        decorationUrl: safeDecorationUrl(theme.decorationUrl)
      };
    }).filter(Boolean);
  }

  function builtInFestivals(now, rows) {
    var year = istParts(now).year;
    var preset = PRESET_BY_SLUG["new-year"];
    return [year - 1, year, year + 1].map(function (festivalYear) {
      var start = istMidnight(festivalYear, 1, 1);
      return {
        id: "builtin:new-year:" + festivalYear,
        slug: preset.slug,
        name: preset.name,
        source: "builtin",
        activeFrom: start,
        activeUntil: addCalendarDays(start, DEFAULT_DURATION_DAYS),
        durationDays: DEFAULT_DURATION_DAYS,
        priority: preset.priority,
        enabled: true,
        greeting: preset.greeting.replace("{{year}}", String(festivalYear)),
        decoration: preset.decoration,
        animation: preset.animation,
        colors: preset.colors,
        year: festivalYear
      };
    }).filter(function (festival) {
      return !(rows || []).some(function (row) {
        if (row.slug !== "new-year") return false;
        var rowYear = Number(row.year);
        if (!rowYear && row.active_from) {
          var rowStart = new Date(row.active_from);
          if (!isNaN(rowStart.getTime())) rowYear = istParts(rowStart).year;
        }
        return rowYear === festival.year;
      });
    });
  }

  function resolveActiveFestival(now, rows, paused) {
    if (paused) return null;
    var calendar = builtInFestivals(now, rows).concat(normalizeRows(rows));
    var candidates = calendar.filter(function (festival) {
      return festival.enabled && festival.activeFrom <= now && now < festival.activeUntil;
    });
    candidates = candidates.filter(function (festival) {
      return !calendar.some(function (other) {
        return other.priority > festival.priority &&
          other.activeFrom <= now &&
          other.id !== festival.id &&
          other.activeFrom < festival.activeUntil &&
          other.activeUntil > festival.activeFrom;
      });
    });
    candidates.sort(function (a, b) {
      return b.priority - a.priority ||
        b.activeFrom.getTime() - a.activeFrom.getTime() ||
        (a.source === b.source ? 0 : a.source === "calendar" ? -1 : 1) ||
        String(a.id).localeCompare(String(b.id));
    });
    return candidates[0] || null;
  }

  function getPreset(slug) {
    var preset = PRESET_BY_SLUG[slug] || PRESET_BY_SLUG.custom;
    return {
      slug: preset.slug,
      name: preset.name,
      greeting: preset.greeting,
      decoration: preset.decoration,
      animation: preset.animation,
      priority: preset.priority,
      colors: {
        headerBg: preset.colors.headerBg || "#ffffff",
        headerBorder: preset.colors.headerBorder || "#e4eaf2",
        accent1: preset.colors.accent1,
        accent2: preset.colors.accent2,
        greetingColor: preset.colors.greetingColor || "#10243a"
      }
    };
  }

  var api = {
    timezone: TIMEZONE,
    defaultDurationDays: DEFAULT_DURATION_DAYS,
    presets: PRESETS.map(function (preset) { return { slug: preset.slug, name: preset.name }; }),
    getPreset: getPreset,
    istMidnight: istMidnight,
    addCalendarDays: addCalendarDays,
    dateString: dateString,
    resolveActiveFestival: resolveActiveFestival,
    normalizeRows: normalizeRows
  };
  window.SK = window.SK || {};
  if (window.SK.FestivalThemes) return;
  window.SK.FestivalThemes = api;

  var header = document.querySelector(".site-header");
  if (!header) return;

  var topbar = document.querySelector(".topbar");
  var tagline = document.querySelector(".topbar-left > span");
  var originalTagline = tagline ? tagline.textContent : "";
  var originalTopbarHeight = topbar ? topbar.getBoundingClientRect().height : 0;
  var style = document.createElement("style");
  style.textContent = [
    ".site-header.festival-active{background:var(--festival-header-bg,#fff);border-bottom:1px solid var(--festival-header-border,#e4eaf2);box-shadow:0 10px 34px rgba(8,24,45,.12);transition:background-color .25s ease,border-color .25s ease}",
    ".site-header.festival-active:after{position:absolute;inset:0;z-index:0;content:\"\";pointer-events:none;opacity:.34;background:linear-gradient(90deg,transparent 0,rgba(247,223,163,.08) 50%,transparent 100%),radial-gradient(circle at 12% 35%,var(--festival-accent-1),transparent 13%),radial-gradient(circle at 86% 58%,var(--festival-accent-2),transparent 16%)}",
    ".site-header[data-festival-decoration=\"sparks\"]{isolation:isolate}",
    ".site-header[data-festival-decoration=\"sparks\"] .nav-links a:not(.btn),.site-header[data-festival-decoration=\"sparks\"] .menu-toggle{color:#fff}",
    ".site-header[data-festival-decoration=\"sparks\"] .nav-links .active,.site-header[data-festival-decoration=\"sparks\"] .nav-links a:not(.btn):hover{color:var(--festival-accent-1)!important}",
    ".site-header[data-festival-decoration=\"sparks\"] .brand-logo{filter:brightness(1.08) contrast(1.05)}",
    ".site-header .festival-motifs{position:absolute;z-index:0;left:50%;top:50%;width:42%;overflow:hidden;transform:translate(-50%,-50%);color:var(--festival-accent-2);font-family:\"Manrope\",sans-serif;font-size:.82rem;font-weight:800;letter-spacing:.65rem;text-align:center;text-shadow:0 0 7px var(--festival-accent-1),0 0 18px rgba(247,223,163,.38);opacity:.9;pointer-events:none;white-space:nowrap}",
    ".site-header .festival-decoration-image{position:absolute;z-index:0;right:20%;top:50%;width:48px;height:48px;object-fit:contain;transform:translateY(-50%);opacity:.17;pointer-events:none}",
    ".site-header.festival-active .nav{position:relative;z-index:1}",
    ".topbar.festival-active{border-bottom:1px solid var(--festival-accent-1);background:linear-gradient(90deg,#08182d,#10243a 58%,#08182d)}.topbar.festival-active .topbar-left>span{display:inline-flex;min-height:24px;align-items:center;padding:3px 10px;color:var(--festival-greeting-color,#f7dfa3);border:1px solid rgba(247,223,163,.38);border-radius:999px;background:rgba(247,223,163,.08);font-family:\"Manrope\",sans-serif;font-size:.72rem;font-weight:800;letter-spacing:.04em;box-shadow:0 0 18px rgba(247,223,163,.08)}",
    ".site-header[data-festival-animation=\"fireworks\"] .festival-motifs{animation:sk-festival-spark 3s ease-in-out infinite}",
    ".site-header[data-festival-animation=\"sparkles\"] .festival-motifs{animation:sk-festival-spark 4s ease-in-out infinite}",
    ".site-header[data-festival-animation=\"gentle\"] .festival-motifs{animation:sk-festival-drift 8s ease-in-out infinite}",
    "@keyframes sk-festival-spark{0%,100%{opacity:.58;transform:translate(-50%,-50%) scale(.94)}50%{opacity:1;transform:translate(-50%,-50%) scale(1.1)}}",
    "@keyframes sk-festival-drift{0%,100%{transform:translate(-50%,-50%)}50%{transform:translate(-50%,calc(-50% - 3px))}}",
    "@media(max-width:760px){.site-header .festival-motifs{left:54%;width:28%;font-size:1.25rem;letter-spacing:.7rem}.site-header .festival-decoration-image{right:18%;width:34px;height:34px}}",
    "@media(prefers-reduced-motion:reduce){.site-header.festival-active,.site-header .festival-motifs{animation:none!important;transition:none!important}}"
  ].join("");
  document.head.appendChild(style);

  var motifs = document.createElement("span");
  motifs.className = "festival-motifs";
  motifs.setAttribute("aria-hidden", "true");
  header.appendChild(motifs);
  var decorationImage = null;
  var activeSignature = "";
  var events = [];
  var paused = false;
  var client = null;
  var refreshTimer = null;
  var boundaryTimer = null;
  var refreshInProgress = false;
  var fireworksCanvas = null;
  var fireworksFrame = 0;
  var fireworksResizeHandler = null;
  var fireworksMotionHandler = null;
  var fireworksMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  function stopPageFireworks() {
    if (fireworksFrame) window.cancelAnimationFrame(fireworksFrame);
    fireworksFrame = 0;
    if (fireworksResizeHandler) window.removeEventListener("resize", fireworksResizeHandler);
    fireworksResizeHandler = null;
    if (fireworksMotionHandler) {
      if (fireworksMotionQuery.removeEventListener) fireworksMotionQuery.removeEventListener("change", fireworksMotionHandler);
      else if (fireworksMotionQuery.removeListener) fireworksMotionQuery.removeListener(fireworksMotionHandler);
    }
    fireworksMotionHandler = null;
    if (fireworksCanvas) fireworksCanvas.remove();
    fireworksCanvas = null;
  }

  function launchPageFireworks() {
    stopPageFireworks();
    if (fireworksMotionQuery.matches) return;

    var canvas = document.createElement("canvas");
    var context = canvas.getContext("2d");
    if (!context) return;
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:fixed;inset:0;z-index:40;width:100%;height:100%;pointer-events:none";
    document.body.appendChild(canvas);
    fireworksCanvas = canvas;

    var colors = ["#f2d98e", "#c9a45c", "#8ec5ff", "#ffffff"];
    var bursts = [
      { at: 80, x: 0.15, y: 0.2 },
      { at: 650, x: 0.4, y: 0.58 },
      { at: 1270, x: 0.7, y: 0.24 },
      { at: 1920, x: 0.87, y: 0.66 }
    ];
    var particles = [];
    var burstIndex = 0;
    var startedAt = 0;
    var previousFrame = 0;
    var pixelRatio = 1;

    function resizeCanvas() {
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(window.innerWidth * pixelRatio);
      canvas.height = Math.round(window.innerHeight * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }

    function addBurst(x, y) {
      var centerX = x * window.innerWidth;
      var centerY = y * window.innerHeight;
      for (var i = 0; i < 24; i++) {
        var angle = Math.PI * 2 * i / 24 + Math.random() * 0.12;
        var speed = 65 + Math.random() * 115;
        particles.push({
          x: centerX, y: centerY,
          previousX: centerX, previousY: centerY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          age: 0,
          lifetime: 1200 + Math.random() * 650,
          size: 2.4 + Math.random() * 3,
          rotation: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 2,
          color: colors[Math.floor(Math.random() * colors.length)]
        });
      }
    }

    function drawStar(particle, alpha) {
      var radius = particle.size * (0.55 + alpha * 0.45);
      context.save();
      context.translate(particle.x, particle.y);
      context.rotate(particle.rotation);
      context.globalAlpha = alpha;
      context.fillStyle = particle.color;
      context.beginPath();
      for (var point = 0; point < 8; point++) {
        var angle = point * Math.PI / 4;
        var distance = point % 2 === 0 ? radius : radius * 0.28;
        var x = Math.cos(angle) * distance;
        var y = Math.sin(angle) * distance;
        if (point === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.shadowBlur = 5;
      context.shadowColor = particle.color;
      context.fill();
      context.restore();
    }

    function animate(time) {
      if (!startedAt) startedAt = time;
      var elapsed = time - startedAt;
      var delta = previousFrame ? Math.min((time - previousFrame) / 1000, 0.05) : 0;
      previousFrame = time;
      while (burstIndex < bursts.length && elapsed >= bursts[burstIndex].at) {
        addBurst(bursts[burstIndex].x, bursts[burstIndex].y);
        burstIndex++;
      }
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      particles = particles.filter(function (particle) {
        particle.age += delta * 1000;
        particle.previousX = particle.x;
        particle.previousY = particle.y;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.vy += 34 * delta;
        particle.rotation += particle.spin * delta;
        if (particle.age >= particle.lifetime) return false;
        var fade = Math.min(particle.age / 120, (particle.lifetime - particle.age) / 320, 1);
        context.save();
        context.globalAlpha = Math.max(0, fade) * 0.38;
        context.strokeStyle = particle.color;
        context.lineWidth = 1.2;
        context.beginPath();
        context.moveTo(particle.previousX, particle.previousY);
        context.lineTo(particle.x, particle.y);
        context.stroke();
        context.restore();
        drawStar(particle, Math.max(0, fade) * 0.9);
        return true;
      });
      if (elapsed < 4300 || particles.length) fireworksFrame = window.requestAnimationFrame(animate);
      else stopPageFireworks();
    }

    resizeCanvas();
    fireworksResizeHandler = resizeCanvas;
    window.addEventListener("resize", fireworksResizeHandler);
    fireworksMotionHandler = function (event) {
      if (event.matches) stopPageFireworks();
    };
    if (fireworksMotionQuery.addEventListener) fireworksMotionQuery.addEventListener("change", fireworksMotionHandler);
    else if (fireworksMotionQuery.addListener) fireworksMotionQuery.addListener(fireworksMotionHandler);
    fireworksFrame = window.requestAnimationFrame(animate);
  }

  function createClient() {
    var config = window.SK_SUPABASE_CONFIG || {};
    if (!config.url || !config.publishableKey || !window.supabase || !window.supabase.createClient) return null;
    return window.supabase.createClient(config.url, config.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
  }

  function loadCalendar() {
    if (!client) return Promise.resolve();
    var historyStart = new Date(Date.now() - 60 * 86400000).toISOString();
    return Promise.all([
      client.from("festival_calendar").select("id,slug,name,year,active_from,active_until,duration_days,priority,enabled,greeting,decoration,animation,theme_config").gte("active_until", historyStart),
      client.from("festival_settings").select("theme_paused").eq("id", 1).maybeSingle()
    ]).then(function (results) {
      if (results[0].error) throw results[0].error;
      if (results[1].error) throw results[1].error;
      events = results[0].data || [];
      paused = Boolean(results[1].data && results[1].data.theme_paused);
    });
  }

  function decorationText(kind) {
    var symbols = {
      sparks: "\u2726 \u2727 \u2726",
      kites: "\u25c7 \u25c6 \u25c7",
      tricolor: "\u25cf \u25cf \u25cf",
      flowers: "\u273f \u2726 \u273f",
      mango: "\u273f \u2740 \u273f",
      crescent: "\u263e \u2726 \u2606",
      colors: "\u25c6 \u2726 \u25c6",
      diyas: "\u2726 \u25c8 \u2726",
      snowflakes: "\u2744 \u2726 \u2744"
    };
    return symbols[kind] || "";
  }

  function applyFestival(festival) {
    var signature = festival ? JSON.stringify([
      festival.id, festival.greeting, festival.name, festival.decoration, festival.animation,
      festival.colors, festival.decorationUrl
    ]) : "";
    if (activeSignature === signature) return;
    activeSignature = signature;
    if (!festival) {
      stopPageFireworks();
      header.classList.remove("festival-active");
      header.removeAttribute("data-festival-decoration");
      header.removeAttribute("data-festival-animation");
      header.style.removeProperty("--festival-header-bg");
      header.style.removeProperty("--festival-header-border");
      header.style.removeProperty("--festival-accent-1");
      header.style.removeProperty("--festival-accent-2");
      header.style.removeProperty("--festival-greeting-color");
      motifs.textContent = "";
      if (decorationImage) decorationImage.remove();
      decorationImage = null;
      if (topbar) topbar.classList.remove("festival-active");
      if (topbar) {
        topbar.style.removeProperty("min-height");
        topbar.style.removeProperty("--festival-accent-1");
        topbar.style.removeProperty("--festival-accent-2");
        topbar.style.removeProperty("--festival-greeting-color");
      }
      if (tagline) tagline.textContent = originalTagline;
      if (tagline) tagline.removeAttribute("aria-live");
      return;
    }
    if (festival.slug === "new-year") launchPageFireworks();
    else stopPageFireworks();
    var colors = festival.colors || {};
    var isNewYear = festival.slug === "new-year";
    header.style.setProperty("--festival-header-bg", safeColor(colors.headerBg, isNewYear ? "#08182d" : "#ffffff"));
    header.style.setProperty("--festival-header-border", safeColor(colors.headerBorder, isNewYear ? "#d8bd75" : "#e4eaf2"));
    header.style.setProperty("--festival-accent-1", safeColor(colors.accent1, isNewYear ? "#f7dfa3" : "#c9a45c"));
    header.style.setProperty("--festival-accent-2", safeColor(colors.accent2, isNewYear ? "#c9a45c" : "#1769aa"));
    header.style.setProperty("--festival-greeting-color", safeColor(colors.greetingColor, isNewYear ? "#f7dfa3" : "#10243a"));
    if (topbar) topbar.style.setProperty("--festival-greeting-color", safeColor(colors.greetingColor, isNewYear ? "#f7dfa3" : "#10243a"));
    if (topbar) {
      topbar.style.minHeight = originalTopbarHeight + "px";
      topbar.style.setProperty("--festival-accent-1", safeColor(colors.accent1, "#c9a45c"));
      topbar.style.setProperty("--festival-accent-2", safeColor(colors.accent2, "#1769aa"));
    }
    header.classList.add("festival-active");
    header.dataset.festivalDecoration = festival.decoration || "sparks";
    header.dataset.festivalAnimation = festival.animation || "none";
    motifs.textContent = isNewYear ? "✦  " + String(festival.year || istParts(festival.activeFrom).year) + "  ✦" : decorationText(festival.decoration);
    if (tagline) tagline.textContent = festival.greeting || festival.name;
    if (tagline) tagline.setAttribute("aria-live", "polite");
    if (topbar) topbar.classList.add("festival-active");
    var imageUrl = safeDecorationUrl(festival.decorationUrl);
    if (imageUrl) {
      if (!decorationImage) {
        decorationImage = document.createElement("img");
        decorationImage.className = "festival-decoration-image";
        decorationImage.alt = "";
        decorationImage.setAttribute("aria-hidden", "true");
        header.appendChild(decorationImage);
      }
      decorationImage.src = imageUrl;
    } else if (decorationImage) {
      decorationImage.remove();
      decorationImage = null;
    }
  }

  function render() {
    applyFestival(resolveActiveFestival(new Date(), events, paused));
  }

  function scheduleNextUpdate() {
    window.clearTimeout(boundaryTimer);
    var now = new Date();
    var parts = istParts(now);
    var next = istMidnight(parts.year, parts.month, parts.day + 1).getTime();
    normalizeRows(events).forEach(function (festival) {
      if (festival.activeFrom.getTime() > now.getTime()) next = Math.min(next, festival.activeFrom.getTime());
      if (festival.activeUntil.getTime() > now.getTime()) next = Math.min(next, festival.activeUntil.getTime());
    });
    var delay = Math.max(1000, Math.min(next - now.getTime(), 2147483000));
    boundaryTimer = window.setTimeout(function () {
      refresh().catch(function (error) { console.error("Festival theme refresh failed.", error); });
    }, delay);
  }

  function refresh() {
    if (refreshInProgress) return Promise.resolve();
    refreshInProgress = true;
    return loadCalendar().catch(function (error) {
      console.error("Festival calendar could not be loaded; using the built-in New Year calendar.", error);
    }).then(function () {
      render();
      scheduleNextUpdate();
    }).finally(function () {
      refreshInProgress = false;
    });
  }

  client = createClient();
  refresh().catch(function (error) { console.error("Festival theme initialization failed.", error); });
  refreshTimer = window.setInterval(function () {
    refresh().catch(function (error) { console.error("Festival calendar refresh failed.", error); });
  }, 15 * 60 * 1000);
  window.addEventListener("focus", function () {
    refresh().catch(function (error) { console.error("Festival calendar refresh failed.", error); });
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) {
      refresh().catch(function (error) { console.error("Festival calendar refresh failed.", error); });
    }
  });
  window.addEventListener("pagehide", function () {
    window.clearTimeout(boundaryTimer);
    window.clearInterval(refreshTimer);
    stopPageFireworks();
  });
})();
