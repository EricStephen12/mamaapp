(function () {
  'use strict';

  /* ===== SECURITY: Public backend endpoint only — ZERO API keys in browser! ===== */
  var API_BASE = 'https://mama-backend-0k9s.onrender.com';
  var STORAGE_KEY = 'mama_web_state_v1';
  var FREE_DAILY_CHATS = 5;

  function safeHttpsUrl(raw) {
    if (typeof raw !== 'string') return '';
    var trimmed = raw.trim();
    if (trimmed.indexOf('./') === 0 || trimmed.indexOf('/') === 0) return trimmed;
    try {
      var u = new URL(trimmed);
      return u.protocol === 'https:' ? u.toString() : '';
    } catch (e) {
      return '';
    }
  }

  function makeEl(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === 'string') node.textContent = text;
    return node;
  }

  function makeSvgIcon(name, size) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', String(size || 20));
    svg.setAttribute('height', String(size || 20));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    function add(tag, attrs) {
      var el = document.createElementNS(NS, tag);
      Object.keys(attrs).forEach(function (k) { el.setAttribute(k, String(attrs[k])); });
      svg.appendChild(el);
    }

    if (name === 'dice') {
      add('rect', { x: 3, y: 3, width: 18, height: 18, rx: 4 });
      add('circle', { cx: 8.5, cy: 8.5, r: 1.2, fill: 'currentColor', stroke: 'none' });
      add('circle', { cx: 15.5, cy: 15.5, r: 1.2, fill: 'currentColor', stroke: 'none' });
      add('circle', { cx: 15.5, cy: 8.5, r: 1.2, fill: 'currentColor', stroke: 'none' });
      add('circle', { cx: 8.5, cy: 15.5, r: 1.2, fill: 'currentColor', stroke: 'none' });
    } else if (name === 'heart' || name === 'heart-filled') {
      add('path', {
        d: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z',
        fill: name === 'heart-filled' ? '#F87171' : 'none',
        stroke: name === 'heart-filled' ? '#F87171' : 'currentColor'
      });
    } else if (name === 'book') {
      add('path', { d: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20' });
      add('path', { d: 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z' });
    } else if (name === 'muted') {
      add('polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' });
      add('line', { x1: 23, y1: 9, x2: 17, y2: 15 });
      add('line', { x1: 17, y1: 9, x2: 23, y2: 15 });
    } else if (name === 'sound') {
      add('polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' });
      add('path', { d: 'M15.54 8.46a5 5 0 0 1 0 7.07' });
      add('path', { d: 'M19.07 4.93a10 10 0 0 1 0 14.14' });
    } else if (name === 'share') {
      add('path', { d: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8' });
      add('polyline', { points: '16 6 12 2 8 6' });
      add('line', { x1: 12, y1: 2, x2: 12, y2: 15 });
    } else if (name === 'chevron') {
      add('polyline', { points: '9 18 15 12 9 6' });
    } else if (name === 'arrow-right') {
      add('line', { x1: 5, y1: 12, x2: 19, y2: 12 });
      add('polyline', { points: '12 5 19 12 12 19' });
    }
    return svg;
  }

  function setIcon(container, name, size) {
    container.textContent = '';
    container.appendChild(makeSvgIcon(name, size));
  }

  var GOALS = [
    { id: 'clear_skin', label: 'Clear Skin', note: 'Omega-rich fish, greens, low grease' },
    { id: 'reduce_weight', label: 'Slim & Debloat', note: 'Light, filling, high-satiety plates' },
    { id: 'muscle_gym', label: 'Gym Muscle', note: 'High protein recovery meals' },
    { id: 'curves_glutes', label: 'Curves & Hips', note: 'Protein paired with slow carbs' },
    { id: 'add_weight', label: 'Clean Bulk', note: 'Dense real-food calories' },
    { id: 'balanced', label: 'Daily Energy', note: 'Steady meals with zero crash' }
  ];

  var GOAL_MEALS = {
    clear_skin: [
      {
        id: 'web-skin-1',
        title: 'Grilled Fish & Avocado Bowl',
        tag: 'Low-Grease · 15 min',
        time: 15,
        video: './assets/videos/salmon-greens.mp4',
        poster: './assets/photos/dish-salmon-greens.jpg',
        author: 'freddiecipoletti',
        ingredients: [['Salmon / Mackerel', '160g'], ['Avocado', '1/2 ripe'], ['Tomato & Greens', '1.5 cups']],
        steps: ['Season fish with garlic, lemon, and salt; grill 5 mins per side.', 'Build a clean bowl with greens, tomato, cucumber, and avocado.', 'Top with warm flaked fish and lemon juice.']
      },
      {
        id: 'web-skin-2',
        title: 'Spiced Tomato & Spinach Eggs',
        tag: 'Clean Oil · 12 min',
        time: 12,
        video: './assets/videos/tomato-eggs.mp4',
        poster: './assets/photos/dish-yam-egg.jpg',
        author: 'harka_cooks',
        ingredients: [['Eggs', '3 large'], ['Fresh Tomato', '1 cup'], ['Spinach', '2 cups']],
        steps: ['Wilt tomato, onion, and spinach lightly in 1 tsp oil.', 'Add whisked seasoned eggs and fold gently until set.']
      },
      {
        id: 'web-skin-3',
        title: 'Catfish Pepper Soup',
        tag: 'Oil-Free Broth · 20 min',
        time: 20,
        video: '',
        poster: './assets/photos/hero-jollof-chicken.jpg',
        author: '',
        ingredients: [['Fresh Catfish', '2 steaks'], ['Pepper Soup Spice', '1 tbsp'], ['Scent Leaf & Ginger', '1 handful']],
        steps: ['Simmer cleaned catfish with onions, ginger, and spice for 15 minutes.', 'Finish with fresh scent leaf and serve hot.']
      },
      {
        id: 'web-skin-4',
        title: 'Boiled Sweet Potato & Fish',
        tag: 'Collagen Fuel · 18 min',
        time: 18,
        video: '',
        poster: './assets/photos/dish-salmon-greens.jpg',
        author: '',
        ingredients: [['Sweet Potato', '1 large'], ['Grilled Fish / Sardines', '1 serving'], ['Greens', '1 cup']],
        steps: ['Boil cubed sweet potato until fork-tender.', 'Serve beside grilled fish or sardines and wilted greens.']
      }
    ],
    reduce_weight: [
      {
        id: 'web-slim-1',
        title: 'Pan-Seared Salmon & Greens',
        tag: 'Low-Oil · 15 min',
        time: 15,
        video: './assets/videos/salmon-greens.mp4',
        poster: './assets/photos/dish-salmon-greens.jpg',
        author: 'freddiecipoletti',
        ingredients: [['Salmon Fillet', '160g'], ['Garlic & Greens', '2 cups'], ['Lemon', '1/2']],
        steps: ['Sear salmon lightly 4 mins per side.', 'Flash-sauté greens with garlic and lemon juice.']
      },
      {
        id: 'web-slim-2',
        title: 'Spiced Tomato Eggs',
        tag: 'High-Satiety · 12 min',
        time: 12,
        video: './assets/videos/tomato-eggs.mp4',
        poster: './assets/photos/dish-yam-egg.jpg',
        author: 'harka_cooks',
        ingredients: [['Eggs', '3 large'], ['Tomatoes', '1 cup'], ['Pepper & Onion', '1/2 cup']],
        steps: ['Cook diced tomato and onion down in 1 tsp oil.', 'Scramble eggs softly into the sauce.']
      },
      {
        id: 'web-slim-3',
        title: 'Catfish Pepper Soup',
        tag: 'Fast Debloat · 20 min',
        time: 20,
        video: '',
        poster: './assets/photos/hero-jollof-chicken.jpg',
        author: '',
        ingredients: [['Fresh Catfish', '2 steaks'], ['Pepper Soup Spice', '1 tbsp'], ['Scent Leaf', '1 handful']],
        steps: ['Simmer fish with aromatics and spice 15 mins.', 'Serve steaming hot — zero frying oil.']
      }
    ],
    muscle_gym: [
      {
        id: 'web-gym-1',
        title: 'Honey Garlic Chicken',
        tag: '~38g Protein · 15 min',
        time: 15,
        video: './assets/videos/honey-chicken.mp4',
        poster: './assets/photos/dish-honey-chicken.jpg',
        author: 'ayeshafoodartistry',
        ingredients: [['Chicken Breast', '220g'], ['Garlic & Ginger', '1 tbsp'], ['Light Soy & Honey', '1 tbsp']],
        steps: ['Sear diced chicken on high heat until golden.', 'Toss with garlic, ginger, soy, and a touch of honey.']
      },
      {
        id: 'web-gym-2',
        title: 'Salmon & Garlic Greens',
        tag: '~34g Protein · 15 min',
        time: 15,
        video: './assets/videos/salmon-greens.mp4',
        poster: './assets/photos/dish-salmon-greens.jpg',
        author: 'freddiecipoletti',
        ingredients: [['Salmon Fillet', '180g'], ['Greens', '2 cups'], ['Garlic', '2 cloves']],
        steps: ['Pan-sear salmon 4 mins each side.', 'Serve with garlic greens and rice if post-workout.']
      },
      {
        id: 'web-gym-3',
        title: '10-Min Egg Fried Rice',
        tag: '~28g Protein · 10 min',
        time: 10,
        video: './assets/videos/fried-rice.mp4',
        poster: './assets/photos/dish-fried-rice.jpg',
        author: 'chefprex',
        ingredients: [['Eggs', '3 large'], ['Cooked Rice', '1 cup'], ['Mixed Veg & Soy', '1/2 cup']],
        steps: ['Scramble eggs quickly on high heat.', 'Toss in rice, veg, and splash of soy sauce.']
      }
    ],
    curves_glutes: [
      {
        id: 'web-curve-1',
        title: 'Dodo & Peppered Eggs',
        tag: 'Protein + Carbs · 10 min',
        time: 10,
        video: './assets/videos/plantain-eggs.mp4',
        poster: './assets/photos/hero-plantain-eggs.jpg',
        author: 'aramideskitchen',
        ingredients: [['Ripe Plantain', '1 large'], ['Eggs', '3 large'], ['Pepper & Onion', '1/2 cup']],
        steps: ['Brown plantain coins gently.', 'Cook seasoned eggs with diced pepper and onion.']
      },
      {
        id: 'web-curve-2',
        title: 'Honey Garlic Chicken',
        tag: '~38g Protein · 15 min',
        time: 15,
        video: './assets/videos/honey-chicken.mp4',
        poster: './assets/photos/dish-honey-chicken.jpg',
        author: 'ayeshafoodartistry',
        ingredients: [['Chicken', '200g'], ['Rice or Plantain', '1 serving'], ['Garlic', '2 cloves']],
        steps: ['Sear seasoned chicken until golden.', 'Pair with slow-burning carbs for recovery.']
      }
    ],
    add_weight: [
      {
        id: 'web-bulk-1',
        title: 'Jollof Rice & Chicken',
        tag: 'Dense Fuel · 18 min',
        time: 18,
        video: './assets/videos/jollof-chicken.mp4',
        poster: './assets/photos/hero-jollof-chicken.jpg',
        author: 'thehotburner',
        ingredients: [['Rice', '1.5 cups'], ['Chicken', '200g'], ['Tomato Base', '1 cup']],
        steps: ['Sear seasoned chicken until browned.', 'Fry tomato base and steam rice until fluffy.']
      },
      {
        id: 'web-bulk-2',
        title: 'Garlic Butter Pasta',
        tag: 'Calorie-Rich · 12 min',
        time: 12,
        video: './assets/videos/garlic-pasta.mp4',
        poster: './assets/photos/dish-garlic-pasta.jpg',
        author: 'proteinclubnews',
        ingredients: [['Pasta', '140g'], ['Garlic & Butter', '1 tbsp'], ['Eggs or Chicken', '1 serving']],
        steps: ['Boil pasta until tender and save a splash of water.', 'Toss with garlic butter and protein.']
      }
    ],
    balanced: [
      {
        id: 'web-bal-1',
        title: 'Dodo & Peppered Eggs',
        tag: 'Everyday Fuel · 10 min',
        time: 10,
        video: './assets/videos/plantain-eggs.mp4',
        poster: './assets/photos/hero-plantain-eggs.jpg',
        author: 'aramideskitchen',
        ingredients: [['Ripe Plantain', '1 medium'], ['Eggs', '2 large'], ['Pepper & Onion', '1/2 cup']],
        steps: ['Brown plantain coins until golden.', 'Scramble peppered eggs gently alongside.']
      },
      {
        id: 'web-bal-2',
        title: '10-Min Egg Fried Rice',
        tag: 'Quick Meal · 10 min',
        time: 10,
        video: './assets/videos/fried-rice.mp4',
        poster: './assets/photos/dish-fried-rice.jpg',
        author: 'chefprex',
        ingredients: [['Rice', '1 cup'], ['Eggs', '2–3 large'], ['Spring Onion & Veg', '1/2 cup']],
        steps: ['Scramble eggs fast over high heat.', 'Stir-fry rice and veggies 4 minutes.']
      },
      {
        id: 'web-bal-3',
        title: 'Chili Oil Noodles',
        tag: 'Fast Comfort · 5 min',
        time: 5,
        video: './assets/videos/spicy-noodles.mp4',
        poster: './assets/photos/dish-spicy-noodles.jpg',
        author: 'recipie.my',
        ingredients: [['Noodles', '1 pack'], ['Egg', '1'], ['Chili Oil & Garlic', '1 tsp']],
        steps: ['Boil noodles 3 minutes and drain.', 'Toss with chili garlic oil and top with an egg.']
      }
    ]
  };

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            hasOnboarded: Boolean(parsed.hasOnboarded),
            goal: typeof parsed.goal === 'string' && GOAL_MEALS[parsed.goal] ? parsed.goal : 'clear_skin',
            muted: typeof parsed.muted === 'boolean' ? parsed.muted : true,
            savedKeys: Array.isArray(parsed.savedKeys) ? parsed.savedKeys.slice(-80) : [],
            plateHistory: Array.isArray(parsed.plateHistory) ? parsed.plateHistory.slice(-240) : [],
            chatUsage: parsed.chatUsage && parsed.chatUsage.dateKey === todayKey()
              ? parsed.chatUsage
              : { dateKey: todayKey(), count: 0 }
          };
        }
      }
    } catch (e) {}
    return {
      hasOnboarded: false,
      goal: 'clear_skin',
      muted: true,
      savedKeys: [],
      plateHistory: [],
      chatUsage: { dateKey: todayKey(), count: 0 }
    };
  }

  var state = loadState();
  var meals = [];
  var activeIndex = 0;
  var activeMealForSheet = null;
  var activeSharePayload = null;
  var selectedCalDate = todayKey();
  var videoCache = {};
  var mamaHistory = [];
  var toastTimer = null;
  var isSendingMama = false;
  var initialDeepLinkDishId = '';

  function findDishLocation(dishId) {
    if (!dishId) return null;
    var goalKeys = Object.keys(GOAL_MEALS);
    for (var i = 0; i < goalKeys.length; i++) {
      var gKey = goalKeys[i];
      var list = GOAL_MEALS[gKey];
      for (var j = 0; j < list.length; j++) {
        if (list[j].id === dishId) return { goal: gKey, dishId: dishId };
      }
    }
    return null;
  }

  function applyDeepLinkFromUrl() {
    try {
      var params = new URLSearchParams(window.location.search);
      var qGoal = params.get('goal');
      var qDish = params.get('dish');
      if (qGoal && GOAL_MEALS[qGoal]) {
        state.goal = qGoal;
        state.hasOnboarded = true;
      }
      if (qDish) {
        var found = findDishLocation(qDish);
        if (found) {
          if (!qGoal || !GOAL_MEALS[qGoal]) {
            state.goal = found.goal;
          }
          state.hasOnboarded = true;
          initialDeepLinkDishId = found.dishId;
        }
      }
    } catch (e) {}
  }

  function buildShareUrl(meal) {
    var base = window.location.origin + window.location.pathname;
    if (window.location.protocol === 'file:') {
      return 'https://mamadish.app/app.html?goal=' + encodeURIComponent(state.goal) + '&dish=' + encodeURIComponent(meal.id);
    }
    return base + '?goal=' + encodeURIComponent(state.goal) + '&dish=' + encodeURIComponent(meal.id);
  }

  function openShareSheet(meal) {
    var url = buildShareUrl(meal);
    var goalLabel = getGoalObj(state.goal).label;
    var text = meal.title + ' (' + meal.time + ' min · ' + goalLabel + ') on Mama Dish';
    activeSharePayload = { title: meal.title, text: text, url: url };

    var safePoster = safeHttpsUrl(meal.poster);
    var img = document.getElementById('share-preview-img');
    if (safePoster) {
      img.src = safePoster;
      img.alt = meal.title;
    }
    document.getElementById('share-sub').textContent = 'Opens straight to ' + goalLabel;
    document.getElementById('share-preview-title').textContent = meal.title;
    document.getElementById('share-preview-meta').textContent = meal.tag;

    var urlInput = document.getElementById('share-url-input');
    urlInput.value = url;

    var copyBtn = document.getElementById('share-copy-btn');
    copyBtn.textContent = 'Copy';

    document.getElementById('share-wa-btn').href =
      'https://wa.me/?text=' + encodeURIComponent(text + ' ' + url);
    document.getElementById('share-x-btn').href =
      'https://x.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url);
    document.getElementById('share-tg-btn').href =
      'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text);

    var nativeBtn = document.getElementById('share-native-btn');
    if (typeof navigator.share === 'function') {
      nativeBtn.classList.remove('hidden');
    } else {
      nativeBtn.classList.add('hidden');
    }

    document.getElementById('share-sheet').classList.remove('hidden');
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function showToast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.add('hidden');
    }, 2200);
  }

  function getGoalObj(id) {
    for (var i = 0; i < GOALS.length; i++) {
      if (GOALS[i].id === id) return GOALS[i];
    }
    return GOALS[0];
  }

  function getDatePct(key) {
    var sum = 0;
    for (var i = 0; i < state.plateHistory.length; i++) {
      if (state.plateHistory[i].dateKey === key) {
        sum += Number(state.plateHistory[i].goalDelta) || 34;
      }
    }
    return Math.min(100, sum);
  }

  function getStreak() {
    var logged = {};
    for (var i = 0; i < state.plateHistory.length; i++) {
      logged[state.plateHistory[i].dateKey] = true;
    }
    var cur = new Date();
    var k = todayKey();
    if (!logged[k]) {
      cur.setDate(cur.getDate() - 1);
      var prevKey = cur.getFullYear() + '-' + String(cur.getMonth() + 1).padStart(2, '0') + '-' + String(cur.getDate()).padStart(2, '0');
      if (!logged[prevKey]) return 0;
    }
    var streak = 0;
    while (true) {
      var ck = cur.getFullYear() + '-' + String(cur.getMonth() + 1).padStart(2, '0') + '-' + String(cur.getDate()).padStart(2, '0');
      if (!logged[ck]) break;
      streak += 1;
      cur.setDate(cur.getDate() - 1);
    }
    return streak;
  }

  function updateGoalHeader() {
    var g = getGoalObj(state.goal);
    var pct = getDatePct(todayKey());
    document.getElementById('goal-pill-label').textContent = g.label + (pct > 0 ? ' · ' + pct + '%' : '');
    document.getElementById('goal-fill-bar').style.width = pct + '%';
    var streak = getStreak();
    document.getElementById('popover-streak-label').textContent = streak > 0 ? streak + '-day streak' : 'This week';
    renderWeekDots();
  }

  function renderWeekDots() {
    var host = document.getElementById('popover-week-dots');
    host.textContent = '';
    var letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    var now = new Date();
    for (var i = 6; i >= 0; i--) {
      var d = new Date(now);
      d.setDate(now.getDate() - i);
      var key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      var pct = getDatePct(key);
      var item = makeEl('div', 'week-dot-item');
      var dot = makeEl('div', 'week-dot' + (pct >= 60 ? ' on' : pct > 0 ? ' part' : ''));
      var lbl = makeEl('span', '', letters[d.getDay()]);
      item.appendChild(dot);
      item.appendChild(lbl);
      host.appendChild(item);
    }
  }

  function renderOnboarding() {
    var screen = document.getElementById('onboarding-screen');
    if (state.hasOnboarded) {
      screen.classList.add('hidden');
      return;
    }
    var list = document.getElementById('onb-goal-list');
    list.textContent = '';
    GOALS.forEach(function (g) {
      var btn = makeEl('button', 'onb-row');
      btn.type = 'button';
      var copy = makeEl('span');
      copy.appendChild(makeEl('span', 'onb-row-title', g.label));
      copy.appendChild(makeEl('span', 'onb-row-note', g.note));
      var arrow = makeEl('span', 'onb-row-arrow');
      arrow.appendChild(makeSvgIcon('arrow-right', 15));
      btn.appendChild(copy);
      btn.appendChild(arrow);
      btn.addEventListener('click', function () {
        state.goal = g.id;
        state.hasOnboarded = true;
        saveState();
        screen.classList.add('hidden');
        loadGoalFeed();
      });
      list.appendChild(btn);
    });
    screen.classList.remove('hidden');
  }

  function renderPopoverGoals() {
    var host = document.getElementById('popover-goal-chips');
    host.textContent = '';
    GOALS.forEach(function (g) {
      var chip = makeEl('button', 'goal-chip' + (state.goal === g.id ? ' active' : ''), g.label);
      chip.type = 'button';
      chip.addEventListener('click', function () {
        selectGoal(g.id);
        document.getElementById('goal-popover').classList.add('hidden');
      });
      host.appendChild(chip);
    });
  }

  function renderDesktopGoals() {
    var host = document.getElementById('desktop-goal-list');
    if (!host) return;
    host.textContent = '';
    GOALS.forEach(function (g) {
      var btn = makeEl('button', 'desktop-goal-btn' + (state.goal === g.id ? ' active' : ''), g.label);
      btn.type = 'button';
      btn.addEventListener('click', function () {
        selectGoal(g.id);
      });
      host.appendChild(btn);
    });
  }

  function selectGoal(goalId) {
    if (!GOAL_MEALS[goalId]) return;
    state.goal = goalId;
    state.hasOnboarded = true;
    saveState();
    document.getElementById('onboarding-screen').classList.add('hidden');
    loadGoalFeed();
  }

  function stepSlide(delta) {
    if (!meals.length) return;
    var nextIdx = Math.max(0, Math.min(meals.length - 1, activeIndex + delta));
    if (nextIdx === activeIndex) return;
    var scroller = document.getElementById('feed-scroller');
    var target = scroller.children[nextIdx];
    if (target) {
      activeIndex = nextIdx;
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      syncActiveSlidePlayback();
    }
  }

  function isAnySheetOpen() {
    var ids = ['recipe-sheet', 'calendar-sheet', 'mama-sheet', 'share-sheet'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el && !el.classList.contains('hidden')) return true;
    }
    return false;
  }

  function closeAllOverlays() {
    ['recipe-sheet', 'calendar-sheet', 'mama-sheet', 'share-sheet', 'goal-popover'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
  }

  function fetchLiveVideoForMeal(meal, videoEl, bufEl, authorEl) {
    if (meal.video) return;
    var cacheKey = meal.title + '__' + state.goal;
    if (videoCache[cacheKey]) {
      applyVideoData(videoCache[cacheKey], videoEl, bufEl, authorEl);
      return;
    }
    fetch(API_BASE + '/api/videos/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dish: meal.title, goal: state.goal, mode: 'home' })
    })
      .then(function (r) { return r.json(); })
      .then(function (json) {
        if (json && json.success && json.video && json.video.videoUrl) {
          videoCache[cacheKey] = json.video;
          applyVideoData(json.video, videoEl, bufEl, authorEl);
        }
      })
      .catch(function () {
        bufEl.classList.add('done');
      });
  }

  function applyVideoData(v, videoEl, bufEl, authorEl) {
    var direct = safeHttpsUrl(v.videoUrl);
    if (!direct) return;
    var proxy = API_BASE + '/api/videos/stream?url=' + encodeURIComponent(direct);
    var triedProxy = false;
    videoEl.src = proxy;
    videoEl.addEventListener('error', function () {
      if (!triedProxy) {
        triedProxy = true;
        videoEl.src = direct;
      } else {
        bufEl.classList.add('done');
      }
    });
    if (v.coverUrl && safeHttpsUrl(v.coverUrl)) {
      videoEl.poster = safeHttpsUrl(v.coverUrl);
    }
    if (authorEl && v.author && v.author.unique_id) {
      var cleanHandle = String(v.author.unique_id).replace(/^@/, '');
      authorEl.textContent = '@' + cleanHandle + ' ↗';
      authorEl.href = 'https://www.tiktok.com/@' + encodeURIComponent(cleanHandle);
      authorEl.classList.remove('hidden');
    }
  }

  function syncActiveSlidePlayback() {
    var videos = document.querySelectorAll('.feed-scroller video');
    videos.forEach(function (vid, idx) {
      vid.muted = state.muted;
      if (idx === activeIndex) {
        var p = vid.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      } else {
        vid.pause();
      }
    });
  }

  function loadGoalFeed(targetDishId) {
    updateGoalHeader();
    renderPopoverGoals();
    renderDesktopGoals();
    meals = (GOAL_MEALS[state.goal] || GOAL_MEALS.balanced).slice();
    activeIndex = 0;
    if (targetDishId) {
      for (var t = 0; t < meals.length; t++) {
        if (meals[t].id === targetDishId) {
          activeIndex = t;
          break;
        }
      }
    }

    var scroller = document.getElementById('feed-scroller');
    scroller.textContent = '';

    meals.forEach(function (meal, idx) {
      var slide = makeEl('section', 'slide');
      var ambient = makeEl('div', 'ambient-bg');
      var safePoster = safeHttpsUrl(meal.poster);
      if (safePoster) ambient.style.backgroundImage = 'url("' + safePoster.replace(/"/g, '%22') + '")';
      slide.appendChild(ambient);
      slide.appendChild(makeEl('div', 'ambient-scrim'));

      var backTilt = idx % 2 === 0 ? '2deg' : '-2deg';
      var frontTilt = idx % 2 === 0 ? '-2deg' : '1.9deg';

      var backCard = makeEl('div', 'tilted-back');
      backCard.style.transform = 'rotate(' + backTilt + ') scale(0.965)';
      slide.appendChild(backCard);

      var frame = makeEl('div', 'tilted-frame');
      frame.style.transform = 'rotate(' + frontTilt + ')';

      var posterImg = makeEl('img', 'slide-poster');
      if (safePoster) posterImg.src = safePoster;
      posterImg.alt = meal.title;
      frame.appendChild(posterImg);

      var vid = makeEl('video');
      vid.loop = true;
      vid.muted = state.muted;
      vid.playsInline = true;
      vid.setAttribute('playsinline', '');
      vid.preload = 'metadata';
      if (safePoster) vid.poster = safePoster;
      if (meal.video) vid.src = safeHttpsUrl(meal.video);
      frame.appendChild(vid);

      frame.appendChild(makeEl('div', 'frame-gradient'));
      var bufLine = makeEl('div', 'buffer-line');
      frame.appendChild(bufLine);

      vid.addEventListener('playing', function () {
        bufLine.classList.add('done');
      });
      vid.addEventListener('canplay', function () {
        bufLine.classList.add('done');
      });

      slide.appendChild(frame);

      // Tap frame to pause/play
      frame.addEventListener('click', function () {
        if (vid.paused) {
          var p = vid.play();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } else {
          vid.pause();
        }
      });

      // Right Rail
      var rail = makeEl('div', 'right-rail');

      var mamaBtn = makeEl('button', 'rail-btn');
      mamaBtn.type = 'button';
      var mamaCircle = makeEl('div', 'rail-circle is-mama');
      var mamaImg = makeEl('img');
      mamaImg.src = './assets/mama-mascot.svg';
      mamaImg.alt = 'Mama';
      mamaCircle.appendChild(mamaImg);
      mamaBtn.appendChild(mamaCircle);
      mamaBtn.appendChild(makeEl('span', '', 'Mama'));
      mamaBtn.addEventListener('click', function () {
        openMamaSheet(meal, null);
      });
      rail.appendChild(mamaBtn);

      var pickBtn = makeEl('button', 'rail-btn');
      pickBtn.type = 'button';
      var pickCircle = makeEl('div', 'rail-circle');
      pickCircle.appendChild(makeSvgIcon('dice', 20));
      pickBtn.appendChild(pickCircle);
      pickBtn.appendChild(makeEl('span', '', 'Pick'));
      pickBtn.addEventListener('click', function () {
        var nextIdx = (activeIndex + 1 + Math.floor(Math.random() * Math.max(1, meals.length - 1))) % meals.length;
        var target = scroller.children[nextIdx];
        if (target) target.scrollIntoView({ behavior: 'smooth' });
        showToast('Picked for you');
      });
      rail.appendChild(pickBtn);

      var saveKey = meal.id + '::' + state.goal;
      var saveBtn = makeEl('button', 'rail-btn');
      saveBtn.type = 'button';
      var isSaved = state.savedKeys.indexOf(saveKey) !== -1;
      var heartCircle = makeEl('div', 'rail-circle' + (isSaved ? ' is-saved' : ''));
      setIcon(heartCircle, isSaved ? 'heart-filled' : 'heart', 20);
      var heartLbl = makeEl('span', '', isSaved ? 'Saved' : 'Save');
      saveBtn.appendChild(heartCircle);
      saveBtn.appendChild(heartLbl);
      saveBtn.addEventListener('click', function () {
        var pos = state.savedKeys.indexOf(saveKey);
        if (pos === -1) {
          state.savedKeys.push(saveKey);
          setIcon(heartCircle, 'heart-filled', 20);
          heartCircle.classList.add('is-saved');
          heartLbl.textContent = 'Saved';
          showToast('Saved');
        } else {
          state.savedKeys.splice(pos, 1);
          setIcon(heartCircle, 'heart', 20);
          heartCircle.classList.remove('is-saved');
          heartLbl.textContent = 'Save';
          showToast('Removed');
        }
        saveState();
      });
      rail.appendChild(saveBtn);

      var recBtn = makeEl('button', 'rail-btn');
      recBtn.type = 'button';
      var recCircle = makeEl('div', 'rail-circle');
      recCircle.appendChild(makeSvgIcon('book', 19));
      recBtn.appendChild(recCircle);
      recBtn.appendChild(makeEl('span', '', 'Recipe'));
      recBtn.addEventListener('click', function () {
        openRecipeSheet(meal);
      });
      rail.appendChild(recBtn);

      var soundBtn = makeEl('button', 'rail-btn');
      soundBtn.type = 'button';
      var soundIcon = makeEl('div', 'rail-circle is-small');
      setIcon(soundIcon, state.muted ? 'muted' : 'sound', 16);
      soundBtn.appendChild(soundIcon);
      soundBtn.addEventListener('click', function () {
        state.muted = !state.muted;
        saveState();
        document.querySelectorAll('.rail-circle.is-small').forEach(function (el) {
          setIcon(el, state.muted ? 'muted' : 'sound', 16);
        });
        syncActiveSlidePlayback();
        showToast(state.muted ? 'Muted' : 'Sound on');
      });
      rail.appendChild(soundBtn);

      slide.appendChild(rail);

      // Bottom Food Capsule
      var capWrap = makeEl('div', 'bottom-capsule-wrap');
      var cap = makeEl('button', 'dish-capsule');
      cap.type = 'button';
      var textWrap = makeEl('div');
      textWrap.appendChild(makeEl('h2', 'dish-title', meal.title));
      textWrap.appendChild(makeEl('p', 'dish-meta', meal.tag));
      var actions = makeEl('div', 'dish-actions');
      var shareEl = makeEl('span', 'capsule-icon');
      shareEl.setAttribute('role', 'button');
      shareEl.setAttribute('aria-label', 'Share ' + meal.title);
      shareEl.appendChild(makeSvgIcon('share', 14));
      shareEl.addEventListener('click', function (ev) {
        ev.stopPropagation();
        openShareSheet(meal);
      });
      actions.appendChild(shareEl);
      var chevEl = makeEl('span', 'capsule-icon');
      chevEl.appendChild(makeSvgIcon('chevron', 15));
      actions.appendChild(chevEl);
      cap.appendChild(textWrap);
      cap.appendChild(actions);
      cap.addEventListener('click', function () {
        openRecipeSheet(meal);
      });
      capWrap.appendChild(cap);

      var authorChip = makeEl('a', 'creator-chip' + (meal.author ? '' : ' hidden'));
      authorChip.target = '_blank';
      authorChip.rel = 'noopener noreferrer';
      if (meal.author) {
        authorChip.textContent = '@' + meal.author + ' ↗';
        authorChip.href = 'https://www.tiktok.com/@' + encodeURIComponent(meal.author);
      }
      capWrap.appendChild(authorChip);
      slide.appendChild(capWrap);

      scroller.appendChild(slide);

      // Lazily fetch live TikTok clip through Render for meals without a bundled sample
      if (!meal.video) {
        fetchLiveVideoForMeal(meal, vid, bufLine, authorChip);
      }
    });

    if (activeIndex > 0 && scroller.children[activeIndex]) {
      scroller.scrollTop = scroller.children[activeIndex].offsetTop;
    } else {
      scroller.scrollTop = 0;
    }
    syncActiveSlidePlayback();
  }

  function openRecipeSheet(meal) {
    activeMealForSheet = meal;
    document.getElementById('rec-title').textContent = meal.title;
    document.getElementById('rec-sub').textContent = meal.tag;
    var body = document.getElementById('rec-body');
    body.textContent = '';

    var ingBox = makeEl('div', 'card-box');
    meal.ingredients.forEach(function (pair) {
      var row = makeEl('div', 'ing-row');
      row.appendChild(makeEl('strong', '', pair[0]));
      row.appendChild(makeEl('span', '', pair[1]));
      ingBox.appendChild(row);
    });
    body.appendChild(ingBox);

    meal.steps.forEach(function (stepText, i) {
      var s = makeEl('div', 'step-row');
      s.appendChild(makeEl('span', 'step-num', String(i + 1)));
      s.appendChild(makeEl('span', '', stepText));
      body.appendChild(s);
    });

    document.getElementById('recipe-sheet').classList.remove('hidden');
  }

  function logPlate(meal) {
    state.plateHistory.push({
      id: 'wp-' + Date.now(),
      dishName: meal.title,
      verdictTag: getGoalObj(state.goal).label,
      goalDelta: 34,
      dateKey: todayKey()
    });
    saveState();
    updateGoalHeader();
    showToast('+34% toward ' + getGoalObj(state.goal).label);
  }

  function openCalendarSheet() {
    var g = getGoalObj(state.goal);
    document.getElementById('cal-sub').textContent = 'Tracking ' + g.label;
    var now = new Date();
    var y = now.getFullYear();
    var m = now.getMonth();
    var firstDay = new Date(y, m, 1).getDay();
    var totalDays = new Date(y, m + 1, 0).getDate();

    var onPlanCount = 0;
    var grid = document.getElementById('cal-grid');
    grid.textContent = '';
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(function (ltr) {
      grid.appendChild(makeEl('span', '', ltr));
    });
    for (var b = 0; b < firstDay; b++) {
      grid.appendChild(makeEl('span'));
    }
    for (var d = 1; d <= totalDays; d++) {
      (function (dayNum) {
        var key = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(dayNum).padStart(2, '0');
        var pct = getDatePct(key);
        if (pct >= 60) onPlanCount += 1;
        var cls = 'cal-day-btn' + (pct >= 60 ? ' on' : pct > 0 ? ' part' : '') + (key === selectedCalDate ? ' sel' : '');
        var btn = makeEl('button', cls, String(dayNum));
        btn.type = 'button';
        btn.addEventListener('click', function () {
          selectedCalDate = key;
          openCalendarSheet();
        });
        grid.appendChild(btn);
      })(d);
    }

    document.getElementById('cal-streak-val').textContent = getStreak() + ' days';
    document.getElementById('cal-onplan-val').textContent = onPlanCount + ' days';

    var host = document.getElementById('cal-day-plates');
    host.textContent = '';
    var dayPlates = state.plateHistory.filter(function (p) { return p.dateKey === selectedCalDate; }).reverse();
    if (dayPlates.length === 0) {
      host.appendChild(makeEl('div', 'card-box', 'Nothing logged for this day yet. Tap "Ate This" on any recipe to start your streak.'));
    } else {
      dayPlates.forEach(function (p) {
        var row = makeEl('div', 'card-box');
        row.appendChild(makeEl('strong', '', p.dishName));
        row.appendChild(makeEl('div', 'sheet-sub', '+' + p.goalDelta + '% · ' + p.verdictTag));
        host.appendChild(row);
      });
    }

    document.getElementById('calendar-sheet').classList.remove('hidden');
  }

  function renderMamaThread() {
    var thread = document.getElementById('mama-thread');
    thread.textContent = '';
    mamaHistory.forEach(function (t) {
      thread.appendChild(makeEl('div', 'chat-bubble ' + t.role, t.text));
    });
    thread.scrollTop = thread.scrollHeight;
    var left = Math.max(0, FREE_DAILY_CHATS - state.chatUsage.count);
    document.getElementById('mama-sub').textContent = left <= 2 ? left + ' free chats left today' : 'Your food coach';
  }

  function openMamaSheet(meal, autoMsg) {
    activeMealForSheet = meal;
    mamaHistory = [{
      role: 'mama',
      text: 'Looking at ' + meal.title + ' — ask how it fits ' + getGoalObj(state.goal).label + ' or what to swap.'
    }];
    renderMamaThread();
    document.getElementById('mama-sheet').classList.remove('hidden');
    if (autoMsg) sendMamaMessage(autoMsg);
  }

  function sendMamaMessage(rawMsg) {
    var text = (rawMsg || '').trim();
    if (!text || isSendingMama) return;
    if (state.chatUsage.dateKey !== todayKey()) {
      state.chatUsage = { dateKey: todayKey(), count: 0 };
    }
    if (state.chatUsage.count >= FREE_DAILY_CHATS) {
      showToast('5 free chats used today — get the app for more!');
      return;
    }
    isSendingMama = true;
    var sendBtn = document.getElementById('mama-send-btn');
    if (sendBtn) sendBtn.disabled = true;
    state.chatUsage.count += 1;
    saveState();

    mamaHistory.push({ role: 'user', text: text });
    mamaHistory.push({ role: 'mama', text: 'Thinking...' });
    renderMamaThread();

    var lower = text.toLowerCase();
    var goalName = getGoalObj(state.goal).label;
    var localReply = activeMealForSheet
      ? activeMealForSheet.title + ' works well for ' + goalName + ' — keep oil light and pair with water.'
      : 'Staying steady on ' + goalName + ' today — keep scrolling or tap Pick.';

    if (lower.indexOf('swap') !== -1 && activeMealForSheet && activeMealForSheet.ingredients.length) {
      var ing = activeMealForSheet.ingredients[0][0];
      localReply = 'No ' + ing.toLowerCase() + '? Swap it for boiled eggs, grilled fish, or skinless chicken — still fits ' + goalName + '.';
    } else if (lower.indexOf('streak') !== -1) {
      localReply = 'You are at ' + getDatePct(todayKey()) + '% today with a ' + getStreak() + '-day streak.';
    }

    fetch(API_BASE + '/api/mama/turn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemPrompt: 'You are Mama, a warm concise food coach. Reply in 1-2 short sentences, zero emojis. User goal: ' + goalName + '. Active dish: ' + (activeMealForSheet ? activeMealForSheet.title : 'none') + '. Return JSON {"spokenReply":"..."}.',
        userPrompt: text,
        maxTokens: 160
      })
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var reply = data && data.result && typeof data.result.spokenReply === 'string'
          ? data.result.spokenReply
          : localReply;
        mamaHistory[mamaHistory.length - 1] = { role: 'mama', text: reply };
        renderMamaThread();
      })
      .catch(function () {
        mamaHistory[mamaHistory.length - 1] = { role: 'mama', text: localReply };
        renderMamaThread();
      })
      .finally(function () {
        isSendingMama = false;
        if (sendBtn) sendBtn.disabled = false;
      });
  }

  /* ===== EVENT BINDINGS ===== */
  document.getElementById('onb-skip-btn').addEventListener('click', function () {
    state.hasOnboarded = true;
    saveState();
    document.getElementById('onboarding-screen').classList.add('hidden');
    loadGoalFeed();
  });

  document.getElementById('goal-pill-btn').addEventListener('click', function () {
    document.getElementById('goal-popover').classList.toggle('hidden');
  });

  document.getElementById('popover-cal-btn').addEventListener('click', function () {
    document.getElementById('goal-popover').classList.add('hidden');
    openCalendarSheet();
  });

  document.getElementById('open-cal-btn').addEventListener('click', openCalendarSheet);
  document.getElementById('cal-close-btn').addEventListener('click', function () {
    document.getElementById('calendar-sheet').classList.add('hidden');
  });
  document.getElementById('rec-close-btn').addEventListener('click', function () {
    document.getElementById('recipe-sheet').classList.add('hidden');
  });
  document.getElementById('mama-close-btn').addEventListener('click', function () {
    document.getElementById('mama-sheet').classList.add('hidden');
  });
  document.getElementById('share-close-btn').addEventListener('click', function () {
    document.getElementById('share-sheet').classList.add('hidden');
  });

  ['recipe-sheet', 'calendar-sheet', 'mama-sheet', 'share-sheet'].forEach(function (id) {
    document.getElementById(id).addEventListener('click', function (e) {
      if (e.target === e.currentTarget) {
        e.currentTarget.classList.add('hidden');
      }
    });
  });

  document.getElementById('share-copy-btn').addEventListener('click', function () {
    var input = document.getElementById('share-url-input');
    var copyBtn = document.getElementById('share-copy-btn');
    var url = input.value;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(url).then(function () {
        copyBtn.textContent = 'Copied';
        showToast('Share link copied');
      }).catch(function () {
        input.focus();
        input.select();
        showToast('Press Ctrl+C to copy link');
      });
    } else {
      input.focus();
      input.select();
      showToast('Press Ctrl+C to copy link');
    }
  });

  document.getElementById('share-native-btn').addEventListener('click', function () {
    if (!activeSharePayload || typeof navigator.share !== 'function') return;
    navigator.share(activeSharePayload).catch(function () {});
  });

  var prevBtn = document.getElementById('desktop-prev-btn');
  var nextBtn = document.getElementById('desktop-next-btn');
  if (prevBtn) prevBtn.addEventListener('click', function () { stepSlide(-1); });
  if (nextBtn) nextBtn.addEventListener('click', function () { stepSlide(1); });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeAllOverlays();
      return;
    }
    var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || isAnySheetOpen()) return;
    if (!document.getElementById('onboarding-screen').classList.contains('hidden')) return;
    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      stepSlide(1);
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      stepSlide(-1);
    }
  });

  document.getElementById('rec-ate-btn').addEventListener('click', function () {
    if (activeMealForSheet) logPlate(activeMealForSheet);
    document.getElementById('recipe-sheet').classList.add('hidden');
  });

  document.getElementById('rec-swap-btn').addEventListener('click', function () {
    document.getElementById('recipe-sheet').classList.add('hidden');
    if (activeMealForSheet) openMamaSheet(activeMealForSheet, 'Swap an ingredient');
  });

  document.getElementById('mama-send-btn').addEventListener('click', function () {
    var input = document.getElementById('mama-input');
    var v = input.value;
    input.value = '';
    sendMamaMessage(v);
  });

  document.getElementById('mama-input').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      var v = e.target.value;
      e.target.value = '';
      sendMamaMessage(v);
    }
  });

  var scrollEl = document.getElementById('feed-scroller');
  var scrollDebounce = null;
  scrollEl.addEventListener('scroll', function () {
    if (scrollDebounce) clearTimeout(scrollDebounce);
    scrollDebounce = setTimeout(function () {
      var h = scrollEl.clientHeight || 1;
      var next = Math.max(0, Math.min(meals.length - 1, Math.round(scrollEl.scrollTop / h)));
      if (next !== activeIndex) {
        activeIndex = next;
        syncActiveSlidePlayback();
      }
    }, 90);
  });

  // Boot
  applyDeepLinkFromUrl();
  renderOnboarding();
  loadGoalFeed(initialDeepLinkDishId);
})();
