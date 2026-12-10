'use strict';
// OpenAI API сұраулары. Кілт тек серверде (.env → OPENAI_API_KEY).

const OPENAI_API_KEY = (process.env.OPENAI_API_KEY || '').trim();
const config = {
  key: OPENAI_API_KEY,
  baseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
  textModel: process.env.OPENAI_TEXT_MODEL || 'gpt-4.1-mini',
  get quizModel() { return process.env.OPENAI_QUIZ_MODEL || this.textModel; },
  get gradeModel() { return process.env.OPENAI_GRADE_MODEL || (process.env.OPENAI_TEXT_MODEL ? this.textModel : 'gpt-4.1'); }, // қазақша пікірі тазарақ
  get storyModel() { return process.env.OPENAI_STORY_MODEL || this.textModel; },
  transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-4o-mini-transcribe',
  transcribeLanguage: process.env.OPENAI_TRANSCRIBE_LANGUAGE || 'kk',
  timeoutMs: Number(process.env.OPENAI_TIMEOUT_MS) || 60000,
  demo: !OPENAI_API_KEY || process.env.FORCE_DEMO === '1'
};

class UpstreamError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function openaiFetch(endpoint, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const res = await fetch(`${config.baseUrl}${endpoint}`, {
      ...init,
      headers: { Authorization: `Bearer ${config.key}`, ...(init.headers || {}) },
      signal: controller.signal
    });
    const bodyText = await res.text();
    if (!res.ok) throw new UpstreamError(`OpenAI ${endpoint} ${res.status}: ${bodyText.slice(0, 300)}`, res.status);
    return JSON.parse(bodyText);
  } catch (err) {
    if (err.name === 'AbortError') throw new UpstreamError(`OpenAI ${endpoint}: уақыт бітті`, 504);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function chatJson({ model, system, user, schemaName, schema }) {
  const data = await openaiFetch('/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      response_format: { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema } }
    })
  });
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new UpstreamError('OpenAI жауабында мазмұн жоқ', 502);
  return JSON.parse(content);
}

async function transcribe(buffer, mimeType) {
  const type = mimeType || 'audio/webm';
  const ext = /mp4|m4a|aac/.test(type) ? 'm4a' : type.includes('ogg') ? 'ogg' : type.includes('wav') ? 'wav' : type.includes('mpeg') ? 'mp3' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: type.split(';')[0] }), `answer.${ext}`);
  form.append('model', config.transcribeModel);
  form.append('language', config.transcribeLanguage);
  form.append('response_format', 'json');
  const data = await openaiFetch('/audio/transcriptions', { method: 'POST', body: form });
  return data && typeof data.text === 'string' ? data.text : '';
}

module.exports = { config, UpstreamError, chatJson, transcribe };
