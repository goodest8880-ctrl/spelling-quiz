(function () {
  'use strict';

  var DATA = window.QUIZ_DATA;
  var STORE_KEY = 'spellingQuiz.v1';
  var LEVEL_STYLE = {
    low: { step: '새싹 단계', icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 54h40" class="ln"/><path d="M32 54V36" class="ln"/><path d="M32 38c-10 0-16-6-16-14 9 0 16 5 16 14z" class="lf"/><path d="M32 34c0-9 6-15 15-15 0 9-6 15-15 15z" class="lf"/></svg>', cls: 'low', topics: '받침, 겹받침, 소리와 다른 글자' },
    mid: { step: '줄기 단계', icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 56h40" class="ln"/><path d="M32 56V18" class="ln"/><path d="M32 44c-11 0-17-6-17-14 10 0 17 5 17 14z" class="lf"/><path d="M32 36c0-10 7-16 17-16 0 10-7 16-17 16z" class="lf"/><path d="M32 24c-7 0-11-4-11-10 6 0 11 4 11 10z" class="lf"/></svg>', cls: 'mid', topics: '되/돼, 안/않, 사이시옷, 띄어쓰기' },
    high: { step: '나무 단계', icon: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 57h44" class="ln"/><path d="M32 57V34M32 44l-7-6M32 40l8-7" class="ln"/><path d="M32 8c12 0 20 8 20 17 0 8-7 13-14 13H26c-7 0-14-5-14-13 0-9 8-17 20-17z" class="lf"/></svg>', cls: 'high', topics: '로서/로써, 한자어, 기본형 찾기' }
  };
  var PRAISE = ['최고예요!', '잘했어요!', '멋져요!', '훌륭해요!', '맞춤법 박사님!'];

  // ---------- 작은 도구들 ----------
  function $(sel) { return document.querySelector(sel); }
  function $all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(iso) {
    var d = new Date(iso);
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' +
      '일월화수목금토'.charAt(d.getDay()) + ') ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmtShort(iso) {
    var d = new Date(iso);
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function stamp(iso) {
    var d = new Date(iso);
    return '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }
  function fullSentence(q, word) { return esc(q.sentence).replace('___', '<b>' + esc(word) + '</b>'); }
  function pct(a) { return a.total ? Math.round(a.correct / a.total * 100) : 0; }
  function scoreMsg(p) {
    if (p === 100) return '완벽해요! 맞춤법 박사님이에요';
    if (p >= 80) return '아주 잘했어요! 조금만 더 하면 만점이에요';
    if (p >= 50) return '좋아요! 틀린 문제만 다시 보면 금방 늘어요';
    return '괜찮아요! 기억 팁을 읽고 다시 도전해 봐요';
  }

  // ---------- 문제 색인 ----------
  var Q = {};
  var LEVEL = {};
  if (DATA) {
    DATA.levels.forEach(function (lv) {
      LEVEL[lv.id] = lv;
      lv.questions.forEach(function (q) {
        var copy = { levelId: lv.id, levelName: lv.name };
        for (var k in q) { if (Object.prototype.hasOwnProperty.call(q, k)) copy[k] = q[k]; }
        Q[q.id] = copy;
      });
    });
  }

  // ---------- 저장소 (이 기기의 브라우저) ----------
  var store = null;
  function loadStore() {
    if (store) return store;
    var data = null;
    try { data = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { data = null; }
    if (!data || typeof data !== 'object' || !data.users) data = { users: {}, lastNickname: '' };
    store = data;
    return store;
  }
  function saveStore() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(loadStore())); } catch (e) { /* 저장할 수 없는 환경이면 이번 방문 동안만 기억해요 */ }
  }
  function userKey(nick) { return 'u:' + nick; }
  function findUser(nick) { return nick ? loadStore().users[userKey(nick)] || null : null; }
  function getUser(nick) {
    var s = loadStore();
    var key = userKey(nick);
    if (!s.users[key]) s.users[key] = { attempts: [], wrongNote: {} };
    return s.users[key];
  }
  function pendingWrongIds(nick) {
    var u = findUser(nick);
    if (!u) return [];
    return Object.keys(u.wrongNote).filter(function (id) { return Q[id] && !u.wrongNote[id].cleared; });
  }

  // ---------- 상태 ----------
  var state = { nick: '', round: null, lastAttempt: null, lastCount: 10 };

  function show(name) {
    ['home', 'quiz', 'result', 'records'].forEach(function (s) {
      document.getElementById('screen-' + s).hidden = (s !== name);
    });
    window.scrollTo(0, 0);
  }
  function updateWho() {
    var who = $('#who');
    if (state.nick) { who.textContent = state.nick + ' 님'; who.hidden = false; } else { who.hidden = true; }
  }
  function setNick(nick) {
    state.nick = nick;
    loadStore().lastNickname = nick;
    getUser(nick);
    saveStore();
    updateWho();
  }
  function readNick() {
    var input = $('#nickname');
    var v = input.value.trim().replace(/\s+/g, ' ');
    if (!v) {
      $('#home-error').textContent = '먼저 별명을 적어 주세요! ✏️';
      input.focus();
      return null;
    }
    $('#home-error').textContent = '';
    return v;
  }

  // ---------- 홈 ----------
  function renderLevelCards() {
    $('#level-list').innerHTML = DATA.levels.map(function (lv) {
      var st = LEVEL_STYLE[lv.id] || { step: '', icon: '', cls: 'low', topics: '' };
      return '<button type="button" class="level-card level-' + st.cls + '" data-level="' + esc(lv.id) + '">' +
        '<span class="lv-icon">' + st.icon + '</span>' +
        '<span class="lv-step">' + esc(st.step) + '</span>' +
        '<span class="lv-name">' + esc(lv.name) + '</span>' +
        '<span class="lv-grades">' + esc(lv.grades) + ' · ' + lv.questions.length + '문항</span>' +
        '<span class="lv-topics">' + esc(st.topics) + '</span>' +
        '<span class="lv-go">시작하기</span></button>';
    }).join('');
  }
  function updateReviewBanner() {
    var nick = $('#nickname').value.trim().replace(/\s+/g, ' ');
    var n = pendingWrongIds(nick).length;
    $('#review-count').textContent = n;
    $('#review-banner').hidden = n === 0;
  }
  function goHome() {
    updateReviewBanner();
    show('home');
  }

  // ---------- 퀴즈 진행 ----------
  function startRound(opts) {
    state.round = {
      mode: opts.mode, levelId: opts.levelId, title: opts.title,
      questions: opts.questions, idx: 0, items: [], answered: false
    };
    show('quiz');
    renderQuestion();
  }
  function startLevel(levelId) {
    var nick = readNick();
    if (!nick) return;
    setNick(nick);
    var lv = LEVEL[levelId];
    var checked = document.querySelector('input[name="count"]:checked');
    var count = Number(checked ? checked.value : 10) || 10;
    state.lastCount = count;
    var qs = shuffle(lv.questions).slice(0, Math.min(count, lv.questions.length)).map(function (q) { return Q[q.id]; });
    startRound({ mode: 'normal', levelId: levelId, title: lv.name, questions: qs });
  }
  function startReview(ids, title) {
    var qs = shuffle(ids.filter(function (id) { return Q[id]; })).map(function (id) { return Q[id]; });
    if (!qs.length) return;
    startRound({ mode: 'review', levelId: 'review', title: title, questions: qs });
  }

  function renderQuestion() {
    var r = state.round;
    var q = r.questions[r.idx];
    r.answered = false;
    var badge = $('#quiz-level');
    if (r.mode === 'review') {
      badge.textContent = r.title;
      badge.className = 'badge review';
    } else {
      badge.textContent = q.levelName;
      badge.className = 'badge ' + ((LEVEL_STYLE[q.levelId] || {}).cls || '');
    }
    $('#quiz-count').textContent = (r.idx + 1) + ' / ' + r.questions.length + ' 문제';
    updateScoreLabel();
    $('#progress-bar').style.width = (r.idx / r.questions.length * 100) + '%';
    $('#q-category').textContent = (r.mode === 'review' ? q.levelName + ' · ' : '') + q.category;
    $('#q-sentence').innerHTML = esc(q.sentence).replace('___', '<span class="blank" id="blank">?</span>');
    $('#choices').innerHTML = shuffle(q.choices).map(function (c, i) {
      return '<button type="button" class="choice" data-choice="' + esc(c) + '">' +
        '<span class="key" aria-hidden="true">' + (i + 1) + '</span>' + esc(c) + '</button>';
    }).join('');
    var fb = $('#feedback');
    fb.hidden = true;
    fb.innerHTML = '';
    $('#btn-next').hidden = true;
    resetQuitButton();
  }
  function updateScoreLabel() {
    var r = state.round;
    var c = r.items.filter(function (i) { return i.correct; }).length;
    $('#quiz-score').textContent = '맞힌 문제 ' + c + '개';
  }

  function answer(chosen) {
    var r = state.round;
    if (!r || r.answered) return;
    r.answered = true;
    var q = r.questions[r.idx];
    var ok = chosen === q.answer;
    r.items.push({ id: q.id, chosen: chosen, correct: ok });
    recordAnswer(q.id, ok);

    $all('#choices .choice').forEach(function (btn) {
      btn.disabled = true;
      var c = btn.getAttribute('data-choice');
      if (c === q.answer) btn.classList.add('correct');
      else if (c === chosen) btn.classList.add('wrong');
      else btn.classList.add('dim');
    });
    var blank = $('#blank');
    if (blank) { blank.textContent = q.answer; blank.classList.add('filled'); }

    var fb = $('#feedback');
    fb.className = 'feedback ' + (ok ? 'good' : 'bad');
    fb.innerHTML =
      (ok
        ? '<p class="fb-title"><span class="mark ok">정답</span>' + PRAISE[Math.floor(Math.random() * PRAISE.length)] + '</p>'
        : '<p class="fb-title"><span class="mark no">아쉬워요</span>정답은 ' + esc(q.answer) + '</p>') +
      '<p class="fb-sentence">' + fullSentence(q, q.answer) + '</p>' +
      '<p class="fb-explain"><b>왜 그럴까?</b> ' + esc(q.explain) + '</p>' +
      '<p class="fb-tip"><span class="fb-tip-label">기억 팁</span>' + esc(q.tip) + '</p>' +
      (ok ? '' : '<p class="fb-note">이 문제는 오답 노트에 저장했어요. 나중에 다시 풀어 봐요!</p>');
    fb.hidden = false;
    updateScoreLabel();
    $('#progress-bar').style.width = ((r.idx + 1) / r.questions.length * 100) + '%';

    var last = r.idx === r.questions.length - 1;
    var next = $('#btn-next');
    next.textContent = last ? '결과 보기' : '다음 문제 →';
    next.hidden = false;
    try { next.focus({ preventScroll: true }); } catch (e) { next.focus(); }
    if (fb.scrollIntoView) fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function recordAnswer(id, ok) {
    var u = getUser(state.nick);
    var now = new Date().toISOString();
    var e = u.wrongNote[id];
    if (!ok) {
      u.wrongNote[id] = { count: (e ? e.count : 0) + 1, lastWrong: now, cleared: false, clearedAt: null };
    } else if (e && !e.cleared) {
      e.cleared = true;
      e.clearedAt = now;
    }
    saveStore();
  }

  function nextQuestion() {
    var r = state.round;
    if (!r || !r.answered) return;
    if (r.idx < r.questions.length - 1) {
      r.idx += 1;
      renderQuestion();
      window.scrollTo(0, 0);
    } else {
      finishRound(true);
    }
  }

  function finishRound(render) {
    var r = state.round;
    state.round = null;
    if (!r || !r.items.length) { if (render) goHome(); return; }
    var attempt = {
      date: new Date().toISOString(),
      mode: r.mode, levelId: r.levelId, title: r.title,
      planned: r.questions.length,
      total: r.items.length,
      correct: r.items.filter(function (i) { return i.correct; }).length,
      items: r.items.slice()
    };
    getUser(state.nick).attempts.push(attempt);
    saveStore();
    state.lastAttempt = attempt;
    if (render) renderResult(attempt);
  }

  // 그만하기: 두 번 눌러야 끝나요 (실수 방지)
  var quitTimer = null;
  function resetQuitButton() {
    var b = $('#btn-quit');
    b.textContent = '그만하기';
    b.classList.remove('danger');
    b.removeAttribute('data-armed');
    if (quitTimer) { clearTimeout(quitTimer); quitTimer = null; }
  }
  function quitQuiz() {
    var b = $('#btn-quit');
    if (b.getAttribute('data-armed')) { resetQuitButton(); finishRound(true); return; }
    b.setAttribute('data-armed', '1');
    b.classList.add('danger');
    b.textContent = '정말 그만할까요? 한 번 더 누르세요';
    quitTimer = setTimeout(resetQuitButton, 4000);
  }

  // ---------- 결과 ----------
  function noteCard(q, opt) {
    if (!q) return '';
    opt = opt || {};
    return '<div class="note-card">' +
      (opt.meta ? '<p class="nc-meta">' + opt.meta + '</p>' : '') +
      '<p class="nc-sentence">' + fullSentence(q, q.answer) + '</p>' +
      (opt.mine ? '<p class="nc-mine">내가 고른 답: ' + esc(opt.mine) + '</p>' : '') +
      '<p class="nc-explain"><b>왜 그럴까?</b> ' + esc(q.explain) + '</p>' +
      '<p class="nc-tip"><b>기억 팁</b> ' + esc(q.tip) + '</p></div>';
  }

  function resultReportHTML(nick, a) {
    var p = pct(a);
    var wrong = a.items.filter(function (i) { return !i.correct; });
    var h = '<h2>' + esc(nick) + '의 퀴즈 결과</h2>' +
      '<p class="meta">' + fmtDate(a.date) + ' · ' + esc(a.title) +
      (a.total < a.planned ? ' · ' + a.planned + '문제 중 ' + a.total + '문제까지 풀었어요' : '') + '</p>' +
      '<div class="score-box"><span class="score-big">' + p + '점</span><div>' +
      '<p class="score-msg">' + scoreMsg(p) + '</p>' +
      '<p class="meta" style="margin:4px 0 0">' + a.total + '문제 중 ' + a.correct + '문제를 맞혔어요.</p></div></div>';
    h += '<h3>틀린 문제 다시 보기 (' + wrong.length + '개)</h3>';
    h += wrong.length
      ? wrong.map(function (i) { return noteCard(Q[i.id], { mine: i.chosen }); }).join('')
      : '<p class="empty">틀린 문제가 하나도 없어요. 정말 대단해요!</p>';
    h += '<h3>전체 문제</h3><table><thead><tr><th>번호</th><th>바른 문장</th><th>내가 고른 답</th><th>결과</th></tr></thead><tbody>' +
      a.items.map(function (i, n) {
        var q = Q[i.id];
        if (!q) return '';
        return '<tr><td>' + (n + 1) + '</td><td>' + fullSentence(q, q.answer) + '</td><td>' + esc(i.chosen) + '</td>' +
          '<td class="' + (i.correct ? 'ok' : 'no') + '">' + (i.correct ? '<span class="mark ok">정답</span>' : '<span class="mark no">오답</span>') + '</td></tr>';
      }).join('') + '</tbody></table>';
    return h;
  }

  function renderResult(a) {
    $('#result-report').innerHTML = resultReportHTML(state.nick, a);
    var wrongCount = a.items.filter(function (i) { return !i.correct; }).length;
    $('#btn-retry-wrong').hidden = wrongCount === 0;
    $('#btn-again').textContent = a.mode === 'normal' ? '같은 수준 새 문제 풀기' : '다른 문제 풀기';
    show('result');
  }

  // ---------- 내 기록 ----------
  function recordsReportHTML(nick) {
    var u = findUser(nick) || { attempts: [], wrongNote: {} };
    var atts = u.attempts.slice().reverse();
    var totalQ = 0, totalC = 0;
    u.attempts.forEach(function (a) { totalQ += a.total; totalC += a.correct; });
    var notes = Object.keys(u.wrongNote).filter(function (id) { return Q[id]; }).map(function (id) {
      var e = u.wrongNote[id];
      return { id: id, count: e.count, lastWrong: e.lastWrong, cleared: e.cleared, clearedAt: e.clearedAt };
    });
    var pending = notes.filter(function (n) { return !n.cleared; }).sort(function (a, b) {
      return (b.count - a.count) || (a.lastWrong < b.lastWrong ? 1 : -1);
    });
    var done = notes.filter(function (n) { return n.cleared; });

    var h = '<h2>' + esc(nick) + '의 맞춤법 기록</h2>' +
      '<p class="meta">' + fmtDate(new Date().toISOString()) + ' 기준</p>' +
      '<div class="stats">' +
      '<div class="stat"><b>' + u.attempts.length + '번</b><span>퀴즈 도전</span></div>' +
      '<div class="stat"><b>' + totalQ + '문제</b><span>푼 문제</span></div>' +
      '<div class="stat"><b>' + (totalQ ? Math.round(totalC / totalQ * 100) : 0) + '%</b><span>정답률</span></div>' +
      '<div class="stat"><b>' + pending.length + '개</b><span>복습할 문제</span></div></div>';

    h += '<h3>날짜별 점수</h3>';
    h += atts.length
      ? '<table><thead><tr><th>날짜</th><th>수준</th><th>점수</th><th>맞힌 문제</th></tr></thead><tbody>' +
        atts.map(function (a) {
          return '<tr><td>' + fmtShort(a.date) + '</td><td>' + esc(a.title) + '</td><td>' + pct(a) + '점</td><td>' +
            a.correct + ' / ' + a.total + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="empty">아직 푼 퀴즈가 없어요. 홈에서 퀴즈를 시작해 보세요!</p>';

    h += '<h3>오답 노트: 복습이 필요한 문제 (' + pending.length + '개)</h3>';
    h += pending.length
      ? pending.map(function (n) {
          var q = Q[n.id];
          return noteCard(q, { meta: esc(q.levelName) + ' · ' + esc(q.category) + ' · 틀린 횟수 ' + n.count + '번 · 마지막으로 틀린 날 ' + fmtShort(n.lastWrong) });
        }).join('')
      : '<p class="empty">복습할 문제가 없어요. 아주 잘하고 있어요!</p>';

    if (done.length) {
      h += '<h3>다시 풀어서 맞힌 문제 (' + done.length + '개)</h3><ul class="done-list">' +
        done.map(function (n) {
          var q = Q[n.id];
          return '<li>' + fullSentence(q, q.answer) + ' <span class="meta">(' + (n.clearedAt ? fmtShort(n.clearedAt) + ' ' : '') + '복습 완료)</span></li>';
        }).join('') + '</ul>';
    }
    return h;
  }

  function currentNick() {
    var typed = $('#nickname').value.trim().replace(/\s+/g, ' ');
    return typed || state.nick;
  }
  function openRecords() {
    var nick = currentNick();
    if (!nick) {
      goHome();
      $('#home-error').textContent = '별명을 적으면 내 기록을 볼 수 있어요! ✏️';
      $('#nickname').focus();
      return;
    }
    state.nick = nick;
    updateWho();
    renderRecords();
    show('records');
  }
  function renderRecords() {
    $('#records-report').innerHTML = recordsReportHTML(state.nick);
    $('#btn-records-review').hidden = pendingWrongIds(state.nick).length === 0;
    resetClearButton();
  }

  var clearTimer = null;
  function resetClearButton() {
    var b = $('#btn-clear-records');
    b.textContent = '이 별명의 기록 지우기';
    b.removeAttribute('data-armed');
    if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }
  }
  function clearRecords() {
    var b = $('#btn-clear-records');
    if (!b.getAttribute('data-armed')) {
      b.setAttribute('data-armed', '1');
      b.textContent = '정말 지울까요? 되돌릴 수 없어요. 한 번 더 누르세요';
      clearTimer = setTimeout(resetClearButton, 5000);
      return;
    }
    delete loadStore().users[userKey(state.nick)];
    saveStore();
    renderRecords();
  }

  // ---------- 인쇄, 내려받기 ----------
  var FRAMED = (function () { try { return window.self !== window.top; } catch (e) { return true; } })();
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 6000);
  }
  function framedHint() {
    if (FRAMED) toast('인쇄 창이나 파일이 나타나지 않으면, 사이트 주소를 새 창에서 직접 열어 주세요.');
  }
  function printPage() {
    framedHint();
    try { window.print(); } catch (e) { /* 막힌 환경 */ }
  }
  var REPORT_CSS = [
    '.mark{display:inline-block;padding:1px 9px;border-radius:999px;font-size:.85rem;font-weight:700;margin-right:6px}.mark.ok{background:#e4ede0;color:#33543a}.mark.no{background:#f9e3dd;color:#a8402b}',
    'body{margin:0;background:#fff;color:#23231f;font-family:"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;line-height:1.6;word-break:keep-all}',
    '.report{max-width:800px;margin:0 auto;padding:28px 20px}',
    'h2{font-size:1.7rem;margin:0 0 4px;color:#3f5f45}',
    'h3{font-size:1.25rem;margin:24px 0 10px;padding-bottom:6px;border-bottom:2px solid #ece4d4}',
    '.meta{color:#6b6b6b;margin:0 0 12px}',
    '.score-box{display:flex;align-items:center;gap:18px;flex-wrap:wrap;padding:14px;border-radius:14px;background:#fbf1d6}',
    '.score-big{font-size:2.6rem;font-weight:800;color:#3f5f45;line-height:1}',
    '.score-msg{font-size:1.1rem;font-weight:700;margin:0}',
    '.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}',
    '.stat{background:#f8f9fa;border-radius:12px;padding:10px;text-align:center}',
    '.stat b{display:block;font-size:1.5rem;color:#3f5f45}.stat span{font-size:.9rem;color:#6b6b6b}',
    'table{width:100%;border-collapse:collapse;font-size:.95rem}',
    'th,td{padding:7px 9px;border-bottom:1px solid #ece4d4;text-align:left;vertical-align:top}th{background:#f8f9fa}',
    'td b,.nc-sentence b,.done-list b{color:#3f5f45}td.ok{color:#3f5f45;font-weight:700}td.no{color:#e03131;font-weight:700}',
    '.note-card{border:2px solid #ffd8a8;background:#fffdf8;border-radius:12px;padding:12px 14px;margin-bottom:10px;break-inside:avoid}',
    '.nc-sentence{font-size:1.08rem;margin:0 0 4px}.nc-mine{margin:0 0 6px;color:#e03131;font-size:.95rem}',
    '.nc-explain{margin:0 0 6px}.nc-tip{margin:0;background:#fbf1d6;border-radius:8px;padding:7px 10px}',
    '.nc-meta{font-size:.85rem;color:#6b6b6b;margin:0 0 4px}.empty{color:#6b6b6b}',
    '.foot{margin-top:30px;font-size:.85rem;color:#868e96}',
    '@media print{.foot{display:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}tr,.note-card{break-inside:avoid}}'
  ].join('\n');

  function downloadHTML(filename, title, bodyHTML) {
    var doc = '<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(title) + '</title>' +
      '<style>' + REPORT_CSS + '</style></head><body><main class="report">' + bodyHTML +
      '<p class="foot">맞춤법 쑥쑥 퀴즈에서 내려받은 파일이에요. 브라우저에서 열고 Ctrl+P(맥은 ⌘+P)를 누르면 인쇄하거나 PDF로 저장할 수 있어요.</p>' +
      '</main></body></html>';
    framedHint();
    var blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  // ---------- 이벤트 ----------
  function navigate(target) {
    if (state.round && !$('#screen-quiz').hidden) finishRound(false);
    if (target === 'records') openRecords(); else goHome();
  }

  function bind() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest ? e.target : e.target.parentElement;
      var go = el.closest('[data-go]');
      if (go) { navigate(go.getAttribute('data-go')); return; }
      if (el.closest('[data-action="print"]')) { printPage(); return; }
      var lv = el.closest('[data-level]');
      if (lv) { startLevel(lv.getAttribute('data-level')); return; }
      var ch = el.closest('.choice');
      if (ch && !ch.disabled) { answer(ch.getAttribute('data-choice')); return; }
    });

    $('#start-form').addEventListener('submit', function (e) { e.preventDefault(); });
    $('#nickname').addEventListener('input', function () {
      $('#home-error').textContent = '';
      updateReviewBanner();
    });
    $('#btn-next').addEventListener('click', nextQuestion);
    $('#btn-quit').addEventListener('click', quitQuiz);

    $('#btn-home-review').addEventListener('click', function () {
      var nick = readNick();
      if (!nick) return;
      setNick(nick);
      startReview(pendingWrongIds(nick), '오답 노트 복습');
    });
    $('#btn-retry-wrong').addEventListener('click', function () {
      var a = state.lastAttempt;
      if (!a) return;
      startReview(a.items.filter(function (i) { return !i.correct; }).map(function (i) { return i.id; }), '틀린 문제 다시 풀기');
    });
    $('#btn-again').addEventListener('click', function () {
      var a = state.lastAttempt;
      if (a && a.mode === 'normal' && LEVEL[a.levelId]) startLevel(a.levelId); else goHome();
    });
    $('#btn-download-result').addEventListener('click', function () {
      var a = state.lastAttempt;
      if (!a) return;
      downloadHTML('spelling-quiz-result-' + stamp(a.date) + '.html',
        state.nick + '의 맞춤법 퀴즈 결과', resultReportHTML(state.nick, a));
    });
    $('#btn-records-review').addEventListener('click', function () {
      startReview(pendingWrongIds(state.nick), '오답 노트 복습');
    });
    $('#btn-download-records').addEventListener('click', function () {
      downloadHTML('spelling-quiz-records-' + stamp(new Date().toISOString()) + '.html',
        state.nick + '의 맞춤법 기록', recordsReportHTML(state.nick));
    });
    $('#btn-clear-records').addEventListener('click', clearRecords);

    // 키보드: 1~4로 답 고르기, Enter로 다음 문제
    document.addEventListener('keydown', function (e) {
      if ($('#screen-quiz').hidden || !state.round) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (!state.round.answered && /^[1-4]$/.test(e.key)) {
        var btn = $all('#choices .choice')[Number(e.key) - 1];
        if (btn) { e.preventDefault(); btn.click(); }
      } else if (state.round.answered && e.key === 'Enter' && e.target.tagName !== 'BUTTON') {
        e.preventDefault();
        nextQuestion();
      }
    });
  }

  function init() {
    if (!DATA) {
      document.body.innerHTML = '<p style="padding:20px">문제 파일(questions.js)을 불러오지 못했어요.</p>';
      return;
    }
    renderLevelCards();
    var s = loadStore();
    if (s.lastNickname) {
      $('#nickname').value = s.lastNickname;
      state.nick = s.lastNickname;
    }
    bind();
    updateWho();
    goHome();
  }

  init();
})();
