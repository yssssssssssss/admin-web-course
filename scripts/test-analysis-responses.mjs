import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from './support/load.mjs';

const input = {imageDataUrlOrBase64:'data:image/jpeg;base64,aQ==',prompt:'fixture',model:'test'};
const env = {
  GEMINI_YUNWU_KEY:'local', GEMINI_YUNWU_BASE:'https://model.invalid',
  JD_CLOUD_API_KEY:'local', JD_CLOUD_BASE_URL:'https://model.invalid',
};
function analyzer(provider, response) {
  const globals = {AbortController, setTimeout, clearTimeout, fetch: async url => {
    assert.equal(new URL(url).origin, 'https://model.invalid');
    return response;
  }};
  const api = load('lib/'+provider+'_image_analyze.ts',
    {'@/lib/strict_json': load('lib/strict_json.ts',{})},env,globals);
  return api.analyzeImageToStrictJson ?? api.analyzeImageToStrictJsonViaJdcloud;
}

const text = JSON.stringify({prompt_top:'jacket'});
test('Gemini accepts nested text and skips empty candidate parts', async () => {
  const response = Response.json({candidates:[null,{content:{parts:[{}, {text}]}}]});
  const {parsed,provider} = await analyzer('gemini',response)(input);
  assert.equal(parsed.prompt_top,'jacket');
  assert.equal(provider,'Yunwu');
});

test('JDCloud accepts string, multipart and JSON reasoning fallback', async () => {
  for (const message of [{content:text},{content:[{content:text}]},{content:[text]},{reasoning_content:text}]) {
    const response = Response.json({choices:[null,{message}]});
    const {parsed} = await analyzer('jdcloud',response)(input);
    assert.equal(parsed.prompt_top,'jacket');
  }
});

for (const provider of ['gemini','jdcloud']) {
  test(provider+' preserves HTTP error details and rejects missing text', async () => {
    const error = Response.json({reason:'rate limit'},{status:429});
    await assert.rejects(analyzer(provider,error)(input),
      e => e.status===429 && e.response.reason==='rate limit');
    await assert.rejects(analyzer(provider,new Response('unexpected body'))(input),/empty text response/);
  });
}
