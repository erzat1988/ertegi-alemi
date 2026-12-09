const http = require('http');
let gradeCalls = 0; const seen = [];
http.createServer((req, res) => {
  let body = []; req.on('data', (c) => body.push(c)); req.on('end', () => {
    body = Buffer.concat(body);
    const auth = req.headers.authorization;
    const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.url === '/__log') return send(200, seen);
    if (auth !== 'Bearer sk-test-123') return send(401, { error: 'bad key' });
    if (req.url === '/v1/audio/transcriptions') {
      const s = body.toString('latin1');
      seen.push({ t: 'transcribe', model: /name="model"\r\n\r\n([^\r]+)/.exec(s)?.[1], lang: /name="language"\r\n\r\n([^\r]+)/.exec(s)?.[1], bytes: body.length });
      return send(200, { text: 'Қарлығаш адамдарды қорғады, ол масаның тілін жұлып алды' });
    }
    if (req.url === '/v1/chat/completions') {
      const j = JSON.parse(body); const name = j.response_format.json_schema.name;
      seen.push({ t: name, model: j.model, hasStory: j.messages[1].content.includes('[1-бет]'), user: j.messages[1].content.slice(-120) });
      let out;
      if (name === 'children_story') {
        const title = (/Атауы: «([^»]+)»/.exec(j.messages[1].content) || [])[1] || 'Ертегі';
        const pg = (n) => `Бұл «${title}» ертегісінің ${n}-беті. Кейіпкер жолға шығып, досымен бірге қиындықты жеңеді. Ол достықтың қадірін түсінеді.`;
        out = { title, pages: [1, 2, 3, 4, 5].map(pg), quiz: { questions: [
          { focus: 'action', question: 'Кейіпкер не істеді?', options: ['Ұйықтады', 'Досына көмектесті', 'Үйде қалды'], correct_index: 1, page: 2 },
          { focus: 'sequence', question: 'Алдымен не болды?', options: ['Жолға шықты', 'Үйге оралды', 'Ән салды'], correct_index: 0, page: 1 },
          { focus: 'main_idea', question: 'Негізгі ой қандай?', options: ['Жалқаулық', 'Асығыстық', 'Достық пен көмек'], correct_index: 2, page: 5 }],
          open_question: 'Кейіпкер неге көмектесті? Ертегіден бір мысал келтір.' } };
        if (title.includes('Сөйлейтін тас') && !global.failedOnce) { global.failedOnce = true; out.pages = ['тым қысқа']; }
      } else if (name === 'story_quiz') out = { questions: [
        { focus: 'action', question: 'ЖИ: Қарлығаш не істеді?', options: ['Ұйықтады', 'Масаның тілін жұлды', 'Ән салды'], correct_index: 1, page: 4 },
        { focus: 'sequence', question: 'ЖИ: Алдымен не болды?', options: ['Айдаһар Масаны жіберді', 'Қарлығаш ұшып кетті', 'Маса ұйықтады'], correct_index: 0, page: 1 },
        { focus: 'main_idea', question: 'ЖИ: Негізгі ой?', options: ['Жалқаулық', 'Асығыстық', 'Батылдық пен қамқорлық'], correct_index: 2, page: 5 }],
        open_question: 'ЖИ: Қарлығаш неге көмектесті? Ертегіден бір мысал келтір.' };
      else { gradeCalls++; if (gradeCalls === 1) return send(500, { error: 'temporary' });
        out = { relevance_score: 18, evidence_score: 16, feedback: 'Жарайсың! Масаның тілін жұлғанын дұрыс еске түсірдің.', reread_page: 0 }; }
      return send(200, { choices: [{ message: { content: JSON.stringify(out) } }] });
    }
    send(404, {});
  });
}).listen(4010, () => console.log('mock on 4010'));
