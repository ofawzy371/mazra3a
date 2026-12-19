/* تاب «اسأل» — بحث محلي في بيانات البرنامج + توسيع بموديل خارجي لما النت متاح */
(function () {
  var LS = 'ae_ask_v1';
  var STOP = { في:1, من:1, على:1, عن:1, الي:1, هو:1, هي:1, ايه:1, كام:1, كم:1, ازاي:1, عايز:1, عاوز:1, ممكن:1, هل:1, و:1, او:1, مع:1, ده:1, دي:1, بس:1, بعد:1, قبل:1, كل:1, لو:1, ما:1, مش:1, ال:1 };
  var SYN = {
    'بكام':['سعر'], 'سعره':['سعر'], 'اسعار':['سعر'], 'السعر':['سعر'],
    'عليقه':['علف'], 'الاكل':['علف'], 'ياكل':['علف'], 'اكل':['علف'],
    'دوا':['دواء','جرعه'], 'دواء':['جرعه'], 'علاج':['دواء'], 'جرعه':['دواء'],
    'تخزين':['موسم','تخزين'], 'ازرع':['تخزين','موسم'], 'ابدأ':['تخزين','موسم'],
    'تطهير':['تنظيف'], 'نظافه':['تنظيف'],
    'مرض':['اعراض','مخاطر'], 'اعراض':['مرض']
  };
  var ALIAS = {
    chicken:['فراخ','فرخه','دجاج','دجاجه','فروج','تسمين'],
    pigeon:['حمام','زغلول','زغاليل'],
    turkey:['رومي','حبش','ديك رومي'],
    duck:['بط','بطه','مسكوفي','مولر'],
    quail:['سمان','سمانه'],
    rabbit:['ارنب','ارانب','بطه?'],
    calf:['عجل','عجول','بتلو','بقري','جاموس'],
    sheep:['خروف','خراف','ضاني','غنم','اغنام'],
    goat:['ماعز','جدي','جداء'],
    tilapia:['بلطي','بلطيه','نيلي'],
    catfish:['قراميط','قرموط','كاتفش'],
    carp:['مبروك','كارب'],
    mullet:['بوري','بوريه'],
    shrimp:['جمبري','روبيان','جمبري']
  };
  var URLS = {
    flm: 'https://flm.stonech.at/v1/chat/completions',
    kilo: 'https://api.kilo.ai/api/gateway/chat/completions',
    freeai: 'https://api.free.ai/v1/chat/completions',
    openrouter: 'https://openrouter.ai/api/v1/chat/completions'
  };
  var MODELS = [
    { k: 'flm', t: 'flm — بدون مفتاح' },
    { k: 'kilo', t: 'Kilo — بدون مفتاح' },
    { k: 'freeai', t: 'Free.ai — بدون مفتاح' },
    { k: 'openrouter', t: 'OpenRouter — بمفتاحك' }
  ];

  function norm(x) {
    return String(x == null ? '' : x).toLowerCase()
      .replace(/[\u064B-\u0652\u0640\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
      .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  function vocabOf() {
    if (VOCAB) return VOCAB;
    VOCAB = Object.create(null);
    (DOCS || []).forEach(function (d) { (d.w || []).forEach(function (w) { if (w.length > 2) VOCAB[w] = 1; }); });
    return VOCAB;
  }
  function variants(w) {
    var out = [w];
    if (w.indexOf('ال') === 0 && w.length > 3) out.push(w.slice(2));
    if (w.length > 3 && 'ولبكف'.indexOf(w[0]) >= 0) { out.push(w.slice(1)); if (w.slice(1).indexOf('ال') === 0 && w.length > 4) out.push(w.slice(3)); }
    return out;
  }
  function tokens(q) {
    var t = norm(q).split(' ').filter(function (w) { return w.length > 1 && !STOP[w]; });
    var v = vocabOf(), out = [];
    t.forEach(function (w) {
      var vs = variants(w), kept = vs.filter(function (x) { return v[x] || x.length >= 3; });
      (kept.length ? kept : vs).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); });
      (SYN[w] || []).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); });
    });
    return out;
  }
  function settings() {
    var d = { provider: 'kilo', key: '', model: 'deepseek/deepseek-chat-v3-0324:free', detailed: true };
    try { var c = JSON.parse(localStorage.getItem(LS) || 'null'); if (c && typeof c === 'object') { Object.keys(d).forEach(function (k) { if (c[k] !== undefined) d[k] = c[k]; }); } } catch (e) {}
    return d;
  }
  function saveSettings(fd) {
    var s = settings();
    s.provider = fd.get('provider') || s.provider;
    s.key = String(fd.get('key') || '').trim();
    s.model = String(fd.get('model') || '').trim() || s.model;
    s.detailed = true;
    try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) {}
    var box = document.getElementById('asksaved');
    if (box) box.textContent = 'اتحفظ على الجهاز ده بس.';
  }

  /* ---------- بناء فهرس البيانات ---------- */
  var DOCS = null, DOCS_G = -1, DOCS_P = '', VOCAB = null, AG = null, AG_LOADING = false;
  function askGuides() {
    if (AG) return AG;
    if (!AG_LOADING) {
      AG_LOADING = true;
      try { var cached = JSON.parse(localStorage.getItem('ae_guides_v1') || 'null'); if (cached && cached.species) AG = cached.species; } catch (e) {}
      if (!AG && window.GUIDES && window.GUIDES.species) AG = window.GUIDES.species;
      if (!AG && navigator.onLine) {
        fetch(new URL('guides.json', location.href), { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.text() : ''; })
          .then(function (t) { var d = JSON.parse(t); if (d && d.species) { AG = d.species; try { localStorage.setItem('ae_guides_v1', t); } catch (e) {} DOCS = null; } })
          .catch(function () {})
          .then(function () { AG_LOADING = false; });
      } else AG_LOADING = false;
    }
    return AG || {};
  }
  function build() {
    var c = window.ASKCTX ? window.ASKCTX() : {};
    var G0 = askGuides();
    var gN = Object.keys(G0).length;
    var pSig = (c.market && c.market.checked_at) || '';
    if (DOCS && gN === DOCS_G && pSig === DOCS_P) return DOCS;
    var out = [];
    function add(text, src, title, kind) {
      text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
      if (text.length > 2) { var nn = norm(text), hh = norm(title || ''); out.push({ t: text, s: src, k: kind || 'info', n: nn, h: hh, w: nn.split(' '), hw: hh.split(' ') }); }
    }
    (c.species || []).forEach(function (sp) {
      var al = (ALIAS[sp.id] || []).join(' ');
      add(sp.name + ' ' + al + ' — ' + sp.sub + ' · ' + sp.intro, 'برنامج المزرعة · ' + sp.name, sp.name + ' ' + al, 'sp');
      (sp.types || []).forEach(function (t) { add(t.name + ' — ' + t.note, sp.name + ' · الأنواع', sp.name + ' ' + t.name, 'sp'); });
      if (sp.feed) {
        add(sp.feed.note, sp.name + ' · العلف', sp.name + ' علف', 'feed');
        (sp.feed.rows || []).forEach(function (r) {
          add(r.age + ' · ' + r.feed + ' · ' + r.protein + ' · ' + r.amount + (r.tip ? ' · ' + r.tip : ''), sp.name + ' · العلف', sp.name + ' علف ' + r.feed, 'feed');
        });
      }
      if (sp.water) (sp.water.rows || []).forEach(function (r) { add(r[0] + ' · ' + r[1], sp.name + ' · المياه', sp.name + ' مياه حراره', 'water'); });
      if (sp.season) (sp.season.rows || []).forEach(function (r) { add(r[0] + ' · ' + r[1], sp.name + ' · الموسم', sp.name + ' موسم', 'season'); });
      if (sp.meds) (sp.meds.rows || []).forEach(function (r) { add(r.join(' · '), sp.name + ' · الأدوية', sp.name + ' دواء جرعه', 'med'); });
      (sp.schedule || []).forEach(function (r) { add(r.time + ' · ' + r.task, sp.name + ' · الروتين', sp.name, 'sched'); });
      (sp.tips || []).forEach(function (t) { add(t, sp.name + ' · نصائح', sp.name, 'tip'); });
    });
    var G = (c.guide && Object.keys(c.guide).length) ? c.guide : G0;
    Object.keys(G).forEach(function (k) {
      var g = G[k], nm = ((c.species || []).filter(function (x) { return x.id === k; })[0] || {}).name || k;
      (g.seasons || []).forEach(function (x) {
        add(x.name + ' ' + x.months + ' · ' + (x.do || []).join(' · '), nm + ' · الدليل · ' + x.name + (x.src ? ' · ' + x.src : ''), nm + ' ' + x.name + ' موسم', 'season');
      });
      if (g.feed && g.feed.note) add(g.feed.note, nm + ' · الدليل · العلف', nm + ' علف', 'feed');
      if (g.green && g.green.note) add(g.green.note, nm + ' · الدليل · العلف الأخضر', nm + ' برسيم خضره', 'green');
      if (g.insects && g.insects.note) add(g.insects.note, nm + ' · الدليل · الحشرات', nm + ' حشرات', 'insect');
      (g.risks || []).forEach(function (r) { add(r.season + ' · ' + (r.items || []).join(' · '), nm + ' · الدليل · مخاطر', nm + ' مرض مخاطر', 'risk'); });
      if (g.clean) add((g.clean.steps || []).map(function (x) { return x.t; }).join(' · ') + ' ' + (g.clean.rest || ''), nm + ' · الدليل · التنظيف', nm + ' تنظيف تطهير', 'clean');
      if (g.symptoms) (g.symptoms.items || []).forEach(function (it) { add(it.t + ' · ' + (it.causes || []).map(function (x) { return x.n; }).join(' · '), nm + ' · الأعراض', nm + ' اعراض', 'symptom'); });
    });
    if (c.vet && c.vet.rows) {
      Object.keys(c.vet.rows).forEach(function (sid) {
        var sp = ((c.species || []).filter(function (x) { return x.id === sid; })[0] || {}).name || sid;
        c.vet.rows[sid].forEach(function (r) {
          var src = (c.vet.source || {})[r[0]] || [];
          var txt = (src[0] || '') + ' · ' + r.slice(1).map(function (x, i) { return (c.vet.labels[i] || '') + ': ' + x; }).join(' · ');
          add(txt, sp + ' · الأدوية · ' + (src[2] || 'نشرة'), sp + ' دواء جرعه ' + (src[0] || ''), 'med');
        });
      });
    }
    ((c.market && c.market.groups) || []).forEach(function (g) {
      (g.items || []).forEach(function (it) {
        var v = it.min == null ? 'غير منشور' : num(it.min) + (it.max != null && it.max !== it.min ? ' إلى ' + num(it.max) : '');
        var q = (it.quotes || [])[0] || {};
        add((it.label || it.id) + ' · ' + v + ' · ' + (it.date || '') + ' · ' + (q.n || (g.source && g.source.name) || ''), 'الأسعار · ' + g.title, (it.label || it.id) + ' سعر', 'price');
      });
    });
    DOCS = out; DOCS_G = gN; DOCS_P = pSig;
    return out;
  }
  var arnum = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 });
  function num(v) { return arnum.format(v); }

  function intent(q) {
    var w = norm(q).split(' ');
    function any(list) { return w.some(function (x) { return list.some(function (k) { return x === k || (k.length > 3 && x.indexOf(k) === 0); }); }); }
    if (any(['جرعه', 'دوا', 'دواء', 'علاج', 'مضاد', 'تحصين', 'فيتامين'])) return 'med';
    if (any(['سعر', 'بكام', 'بكم', 'اسعار', 'السعر'])) return 'price';
    if (any(['علف', 'عليقه', 'اكل', 'تغذيه', 'وجبه'])) return 'feed';
    if (any(['موسم', 'تخزين', 'ازرع', 'زراعه', 'شهر', 'صيف', 'شتا', 'ربيع', 'خريف', 'امتي'])) return 'season';
    if (any(['تنظيف', 'تطهير', 'تعقيم'])) return 'clean';
    if (any(['اعراض', 'مرض', 'امراض', 'نافق', 'مخاطر'])) return 'symptom';
    return '';
  }
  function search(q, limit) {
    var tk = tokens(q), nq = norm(q), sp = speciesIn(q), spName = sp ? sp.name : '', want = intent(q);
    if (!tk.length) return [];
    var res = build().map(function (d) {
      var sc = 0;
      tk.forEach(function (t) {
        var p = t.slice(0, Math.min(3, t.length)), hit = 0;
        (d.w || []).forEach(function (w) { if (w.slice(0, p.length) === p) hit += (w === t ? 2 : 1); });
        sc += Math.min(hit, 6);
        if ((d.hw || []).some(function (w) { return w.slice(0, p.length) === p; })) sc += 4;
      });
      if (nq.length > 6 && d.n.indexOf(nq) >= 0) sc += 12;
      if (spName && d.s.indexOf(spName) === 0) sc += 8;
      if (want && (d.k === want || (want === 'symptom' && (d.k === 'risk' || d.k === 'symptom')))) sc += 6;
      return { d: d, sc: sc };
    }).filter(function (x) {
      if (x.sc <= 2) return false;
      var k = x.d.k;
      if ((k === 'med' && want !== 'med') || (k === 'price' && want !== 'price')) return false;
      return true;
    });
    res.sort(function (a, b) { return b.sc - a.sc; });
    return res.slice(0, limit || 5);
  }
  /* ---------- إجابات مباشرة من الأرقام ---------- */
  function priceAnswer(q) {
    if (!/سعر|بكام|بكم/.test(norm(q))) return null;
    var hits = search(q, 6).filter(function (x) { return x.d.k === 'price'; });
    if (!hits.length) return null;
    return { html: '<p><b>الأسعار من البرنامج:</b></p>' + hits.slice(0, 4).map(function (x) { return '<div class="rowcard"><span>' + esc(x.d.t) + '</span><p class="marketstamp">' + esc(x.d.s) + '</p></div>'; }).join('') };
  }
  function doseAnswer(q) {
    if (intent(q) !== 'med') return null;
    var all = search(q, 8).filter(function (x) { return x.d.k === 'med'; });
    if (!all.length) return { html: '<p><b>مفيش أدوية مسجلة للنوع ده في البرنامج.</b></p><p class="note">اتأكد مع الطبيب البيطري قبل أي دوا.</p>', stop: true };
    var words = tokens(q).filter(function (w) { return w.length > 4; });
    var named = build().filter(function (d) {
      if (d.k !== 'med') return false;
      var prod = norm(String(d.t).split('·')[0]);
      return words.some(function (w) { return prod.indexOf(w.slice(0, 4)) >= 0; });
    }).map(function (d) { return { d: d }; });
    if (!named.length) {
      return {
        html: '<p><b>الدوا ده مش مسجل في البرنامج.</b></p><p class="note">الأرقام (جرعة/مدة/فترة سحب) مش هتتجاب من برّه — لازم تكون من نشرة معتمدة أو الطبيب. اللي مسجل للنوع ده في البرنامج:</p>' +
          all.slice(0, 3).map(function (x) { return '<div class="rowcard"><span>' + esc(x.d.t) + '</span><p class="marketstamp">' + esc(x.d.s) + '</p></div>'; }).join('') +
          '<p class="note">اتأكد مع الطبيب البيطري من اسم العبوة وتركيزها وفترة السحب.</p>',
        stop: true
      };
    }
    var sp = speciesIn(q), spName = sp ? sp.name : '';
    var mine = spName ? named.filter(function (x) { return x.d.s.indexOf(spName) === 0; }) : named;
    var others = spName ? named.filter(function (x) { return x.d.s.indexOf(spName) !== 0; }) : [];
    function rows(list, n) { return list.slice(0, n).map(function (x) { return '<div class="rowcard"><span>' + esc(x.d.t) + '</span><p class="marketstamp">' + esc(x.d.s) + '</p></div>'; }).join(''); }
    if (!mine.length && others.length) {
      return { html: '<p><b>الدوا ده مسجل في البرنامج لنوع تاني، مش لـ' + esc(spName || 'النوع ده') + '.</b></p>' + rows(others, 2) +
        '<p class="note">مسجل لـ' + esc(spName || 'النوع ده') + ':</p>' + rows(all, 3) +
        '<p class="note">ما تنقلش جرعة أو فترة سحب من نوع لنوع. اتأكد مع الطبيب البيطري.</p>', stop: true };
    }
    var matchedHere = mine.some(function (x) { var prod = norm(String(x.d.t).split('·')[0]); return words.some(function (w) { return prod.indexOf(w.slice(0, 4)) >= 0; }); });
    if (!matchedHere) {
      return { html: '<p><b>الدوا ده مش مسجل للـ' + esc(spName || 'نوع ده') + ' في البرنامج.</b></p><p class="note">الأرقام (جرعة/مدة/فترة سحب) مش هتتجاب من برّه — من نشرة معتمدة أو الطبيب. اللي مسجل للنوع ده:</p>' + rows(all, 3) + '<p class="note">اتأكد مع الطبيب البيطري من اسم العبوة وتركيزها وفترة السحب.</p>', stop: true };
    }
    return { html: '<p><b>من البرنامج:</b></p>' + rows(mine, 3) + '<p class="note">أرقام منشورة جوه التطبيق. الجرعة النهائية وفترة السحب قرار الطبيب.</p>' };
  }
  function feedAnswer(q) {
    var m = norm(q).match(/(\d[\d.,]*)/);
    if (!m || !/علف|عليقه|اكل/.test(norm(q))) return null;
    var count = parseFloat(m[1].replace(/[,٬]/g, ''));
    if (!(count > 0)) return null;
    var sp = speciesIn(q);
    if (!sp) return null;
    var rows = (sp.feed && sp.feed.rows) || [];
    if (!rows.length) return null;
    var nums = rows.map(function (r) { var a = String(r.amount || '').match(/(\d+(?:\.\d+)?)/g); return a ? a.map(Number) : []; });
    var perDay = nums.map(function (a) { return a.length ? a[a.length - 1] : null; });
    var valid = perDay.filter(function (x) { return x; });
    if (!valid.length) return null;
    var first = valid[0], last = valid[valid.length - 1];
    var totalPerBird = (first + last) / 2 * 30 / 1000; /* تقدير خشن معلن */
    var html = '<p><b>حساب العلف لـ' + num(count) + ' ' + esc(sp.unit || '') + ' (' + esc(sp.name) + '):</b></p>' +
      '<table class="rtab"><tr><td>أول مرحلة (من البرنامج)</td><td>' + num(first) + ' جم/يوم</td></tr>' +
      '<tr><td>آخر مرحلة (من البرنامج)</td><td>' + num(last) + ' جم/يوم</td></tr>' +
      '<tr class="sum"><td>اليوم الأول بـ' + num(count) + ' وحدة</td><td>' + num(first * count / 1000) + ' كجم/يوم</td></tr></table>' +
      '<p class="note">الكميات دي من جدول العلف في البرنامج (المرحلة الأولى والأخيرة). الكمية بتتغير مع العمر — استخدم خطة العلف في الدفعة للأرقام اليومية.</p>' +
      '<p class="marketstamp">' + esc(sp.name) + ' · العلف</p>';
    return { html: html };
  }
  function speciesIn(q) {
    var c = window.ASKCTX ? window.ASKCTX() : {}, n = norm(q), best = null;
    (c.species || []).forEach(function (sp) {
      var nm = norm(sp.name + ' ' + (ALIAS[sp.id] || []).join(' '));
      if (n.indexOf(nm) >= 0) best = sp;
      else (nm.split(' ')).forEach(function (w) { if (w.length > 2 && n.indexOf(w) >= 0) best = best || sp; });
    });
    return best;
  }

  /* ---------- الموديل ---------- */
  function ctxFor(q) {
    var hits = search(q, 6), c = window.ASKCTX ? window.ASKCTX() : {};
    var sp = speciesIn(q);
    var lines = ['بيانات من تطبيق المزرعة (استخدمها الأول):'];
    if (sp) lines.push('النوع: ' + sp.name + ' — ' + sp.sub + ' · ' + sp.intro);
    hits.forEach(function (h) { lines.push('- ' + h.d.t.slice(0, 240) + ' [' + h.d.s + ']'); });
    return lines.join('\n');
  }
  function prompt(q) {
    return 'انت مساعد مزرعة مصري خبير. جاوب بالمصري بتفصيل عملي: خطوات مرقّمة وأرقام (كميات، درجات، أيام) لما تنفع. ' +
      'استخدم بيانات البرنامج المرفقة الأول، ولو السؤال محتاج معلومة مش موجودة فيها جاوب من معرفتك العامة ووضّح إن الجزء ده من بره البرنامج. ' +
      'أي جرعة دواء أو سعر مش موجود في البيانات: قوله ووضّح إنه لازم يتأكد مع الطبيب البيطري أو من السوق. ' +
      'لو السؤال ناقص معلومة أساسية (عدد الطيور، الوزن، النوع) اسأل سؤال توضيح واحد بس قبل الجواب. مفيش حشو.';
  }
  function callOne(id, q) {
    var st = settings();
    var body = { messages: [{ role: 'system', content: prompt(q) }, { role: 'user', content: ctxFor(q) + '\n\nالسؤال: ' + q }], max_tokens: 1400, stream: false, temperature: 0.4 };
    var hdr = { 'Content-Type': 'application/json' };
    if (id === 'kilo') body.model = 'kilo-auto/free';
    if (id === 'openrouter') { body.model = st.model; hdr.Authorization = 'Bearer ' + st.key; }
    return fetch(URLS[id], { method: 'POST', headers: hdr, body: JSON.stringify(body), signal: AbortSignal.timeout(id === 'openrouter' ? 30000 : 20000) })
      .then(function (r) { if (!r.ok) throw Error('http' + r.status); return r.text(); })
      .then(function (raw) {
        try { var j = JSON.parse(raw), c = j && j.choices && j.choices[0], t = c && (c.message ? c.message.content : c.text); if (t && String(t).trim()) return { text: String(t).trim(), via: id }; } catch (e) {}
        var txt = raw.split('\n').filter(function (l) { return l.indexOf('data:') === 0; }).map(function (l) { try { var j = JSON.parse(l.slice(5)); return (j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content) || ''; } catch (e) { return ''; } }).join('');
        if (txt.trim()) return { text: txt.trim(), via: id };
        throw Error('empty');
      });
  }
  function callModel(q, alt) {
    var st = settings();
    var chosen = st.provider;
    if (chosen === 'openrouter' && !st.key) return Promise.reject(new Error('nokey'));
    if (alt) {
      var list = ['flm', 'kilo', 'freeai'].filter(function (x) { return x !== chosen; });
      return new Promise(function (resolve, reject) {
        var done = false, fails = 0;
        list.forEach(function (id) {
          callOne(id, q).then(function (r) { if (!done) { done = true; resolve(r); } })
            .catch(function () { fails++; if (fails === list.length && !done) { done = true; reject(new Error('all')); } });
        });
      });
    }
    return callOne(chosen, q);
  }
  /* ---------- الواجهة ---------- */
  function providerLabel(k) {
    var m = MODELS.filter(function (x) { return x.k === k; })[0];
    return m ? m.t.replace(' — بدون مفتاح', '') : k;
  }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function view() {
    var st = settings();
    return '<div class="wrap"><section class="panel"><h3>اسأل عن المزرعة</h3>' +
      '<p class="note">بيرد من بيانات البرنامج الأول (أنواع، علف، أدوية، أسعار، مواسم)، ولو السؤال بره البيانات بيوسّع بموديل لما النت يبقى موجود — وبيوضّح مصدر كل جزء.</p>' +
      '<form id="askform"><label>سؤالك<input name="q" id="askq" maxlength="300" placeholder="مثال: كمية العلف لدورة ١٠٠٠ فرخة؟"></label>' +
      '<button class="btn">اسأل</button></form>' +
      '<p class="note" id="askroute">سؤالك بيروح لـ<b>' + providerLabel(st.provider) + '</b>' + (st.provider === 'openrouter' ? ' بمفتاحك المحفوظ على الجهاز' : ' — مسار عام بدون مفتاح') + '. مفيش أي مسار تاني بياخد سؤالك من غير ما تدوس «جرّب مسار بديل».</p>' +
      '<div id="askout" aria-live="polite"></div>' +
      '<details><summary><b>إعدادات الموديل</b></summary><form id="asksettings">' +
        '<label>المزوّد<select name="provider">' + MODELS.map(function (m) { return '<option value="' + m.k + '"' + (st.provider === m.k ? ' selected' : '') + '>' + m.t + '</option>'; }).join('') + '</select></label>' +
        '<label>مفتاح OpenRouter (اختياري)<input name="key" type="password" value="' + esc(st.key) + '" placeholder="sk-or-..."></label>' +
        '<label>موديل OpenRouter<input name="model" value="' + esc(st.model) + '"></label>' +
        '<button class="btn sm">احفظ</button><span id="asksaved" class="note"></span></form>' +
        '<p class="note">المفتاح بيتحفظ في متصفح الجهاز ده بس ومش بيتبعت لأي مكان غير OpenRouter.</p></details>' +
      '<div class="note"><b>جرّب:</b> ' + ['كمية العلف لدورة ١٠٠٠ فرخة', 'جرعة أوكسي تتراسيكلين للفراخ', 'أحسن وقت لتخزين البلطي', 'سعر كيلو الفراخ البيضاء النهارده'].map(function (x) { return '<button type="button" class="badge" data-askq="' + esc(x) + '">' + esc(x) + '</button>'; }).join(' ') + '</div>' +
      '</section></div>';
  }
  function block(title, html, note) {
    return '<div class="panel"><p><b>' + title + '</b></p>' + html + (note ? '<p class="note">' + note + '</p>' : '') + '</div>';
  }
  function run(q) {
    q = String(q || '').trim();
    var out = document.getElementById('askout');
    if (!out || !q) return;
    var direct = priceAnswer(q) || doseAnswer(q) || feedAnswer(q);
    var hits = search(q, 4);
    if (!direct && !Object.keys(askGuides()).length) {
      out.innerHTML = '<p class="note">بيحمّل بيانات البرنامج…</p>';
      setTimeout(function () { run(q); }, 1500);
      return;
    }
    if (direct) {
      if (direct.stop) { out.innerHTML = block('من بيانات البرنامج', direct.html); return; }
      out.innerHTML = block('من بيانات البرنامج', direct.html) + (hits.length > 3 ? block('كمان من البرنامج', hits.slice(0, 3).map(function (x) { return '<div class="rowcard"><span>' + esc(x.d.t) + '</span><p class="marketstamp">' + esc(x.d.s) + '</p></div>'; }).join('')) : '');
      return;
    }
    var wi = intent(q);
    var kindOk = hits.length && (hits[0].d.k === wi || (wi === 'symptom' && (hits[0].d.k === 'risk' || hits[0].d.k === 'symptom')));
    if (wi && kindOk && hits[0].sc >= 12) {
      out.innerHTML = block('من بيانات البرنامج', hits.slice(0, 3).map(function (x) { return '<div class="rowcard"><span>' + esc(x.d.t) + '</span><p class="marketstamp">' + esc(x.d.s) + '</p></div>'; }).join(''), 'الإجابة من محتوى التطبيق نفسه. لو عايز رأي أوسع أو مقارنة من بره، اكتب السؤال بصيغة تطلب ده.');
      return;
    }
    if (!navigator.onLine) {
      out.innerHTML = (hits.length ? block('من بيانات البرنامج', hits.map(function (x) { return '<div class="rowcard"><span>' + esc(x.d.t) + '</span><p class="marketstamp">' + esc(x.d.s) + '</p></div>'; }).join('')) : '<p class="note">مفيش نت، والسؤال ده مش في بيانات البرنامج. جرّب تسأل عن الأنواع أو العلف أو الأدوية أو الأسعار.</p>');
      return;
    }
    var st0 = settings();
    out.innerHTML = '<p class="note">بيفكر… (بيروح لـ' + providerLabel(st0.provider) + ')</p>';
    callModel(q).then(function (r) {
      out.innerHTML = block('جواب من برّه البرنامج <span class="badge">' + (r.via === 'openrouter' ? 'OpenRouter' : r.via) + '</span>', '<p>' + esc(r.text).replace(/\n/g, '<br>') + '</p>', 'الجواب ده من موديل عام مش من بيانات التطبيق. أي جرعة أو سعر فيه لازم يتأكد مع الطبيب البيطري أو من السوق.') +
        (hits.length ? block('واللي في البرنامج', hits.slice(0, 3).map(function (x) { return '<div class="rowcard"><span>' + esc(x.d.t) + '</span><p class="marketstamp">' + esc(x.d.s) + '</p></div>'; }).join('')) : '');
    }).catch(function (err) {
      if (err && err.message === 'nokey') {
        out.innerHTML = '<p class="note">اختارت OpenRouter من غير مفتاح. حط المفتاح في «إعدادات الموديل» أو غيّر المزوّد.</p>';
        return;
      }
      out.innerHTML = (hits.length ? block('أقرب حاجة في البرنامج', hits.map(function (x) { return '<div class="rowcard"><span>' + esc(x.d.t) + '</span><p class="marketstamp">' + esc(x.d.s) + '</p></div>'; }).join('')) : '') +
        '<p class="note">المسار المختار (' + providerLabel(settings().provider) + ') مش راد دلوقتي. التطبيق شغال من غير نت، والأسئلة اللي في بياناته بتتجاوب عادي.</p>' +
        '<button type="button" class="btn sm ghost" data-askalt="1">جرّب مسار بديل</button>';
    });
  }
  function runAlt(q) {
    q = String(q || '').trim();
    var out = document.getElementById('askout');
    if (!out || !q) return;
    out.innerHTML = '<p class="note">بيفكر… (مسارات بديلة، بموافقتك)</p>';
    callModel(q, true).then(function (r) {
      out.innerHTML = block('جواب من برّه البرنامج <span class="badge">' + r.via + '</span>', '<p>' + esc(r.text).replace(/\n/g, '<br>') + '</p>', 'جواب من موديل عام مش من بيانات التطبيق. أي جرعة أو سعر فيه لازم يتأكد مع الطبيب البيطري أو من السوق.');
    }).catch(function () {
      out.innerHTML = '<p class="note">المسارات البديلة ما ردتش كمان. جرّب تاني بعد شوية.</p>';
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-askalt]') : null;
    if (b) { var q = document.getElementById('askq'); if (q) runAlt(q.value); }
  });
  var _save = saveSettings;
  saveSettings = function (fd) {
    _save(fd);
    var r = document.getElementById('askroute'), st = settings();
    if (r) r.innerHTML = 'سؤالك بيروح لـ<b>' + providerLabel(st.provider) + '</b>' + (st.provider === 'openrouter' ? ' بمفتاحك المحفوظ على الجهاز' : ' — مسار عام بدون مفتاح') + '. مفيش أي مسار تاني بياخد سؤالك من غير ما تدوس «جرّب مسار بديل».';
  };
  window.ASK = { view: view, run: run, saveSettings: saveSettings, search: search, _g: function () { return AG; } };
})();
