/**
 * The assistant's page access and quizzes: what each level refuses, how a reply's
 * PAGE line is read, and which quiz questions are fit to be marked.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePolicy, refusal, takeActions, withoutActions, pageRules, type PageAction } from '../src/chat/page';
import { readQuiz, quizScore } from '../src/chat/quiz';
import type { ChatSource } from '../src/chat/types';

const write: PageAction = { do: 'text', at: '#x', text: 'hi' };
const read: PageAction = { do: 'read', at: 'p' };

test('an unknown or missing level is off, and off refuses everything', () => {
  assert.equal(parsePolicy(undefined, undefined).level, 'off');
  assert.equal(parsePolicy('everything', '').level, 'off');
  assert.deepEqual(parsePolicy('LIMITED', ' .a , .b ').writeSet, ['.a', '.b']);
  assert.deepEqual(parsePolicy('limited', '').writeSet, ['[data-assistant-slot]']);
  assert.ok(refusal(parsePolicy('off', ''), read));
  assert.equal(pageRules(parsePolicy('off', '')), '');
});

test('read allows reading and refuses writing; limited and full allow both', () => {
  assert.equal(refusal(parsePolicy('read', ''), read), null);
  assert.ok(refusal(parsePolicy('read', ''), write));
  assert.equal(refusal(parsePolicy('limited', ''), write), null);
  assert.equal(refusal(parsePolicy('full', ''), write), null);
});

test('attributes that run code are refused at every level; addresses only at full and only safe ones', () => {
  const full = parsePolicy('full', '');
  const limited = parsePolicy('limited', '');
  assert.ok(refusal(full, { do: 'attr', at: 'a', name: 'onclick', value: 'x()' }));
  assert.ok(refusal(full, { do: 'attr', at: 'a', name: 'srcdoc', value: '<p>' }));
  assert.ok(refusal(full, { do: 'attr', at: 'a', name: 'href', value: 'javascript:alert(1)' }));
  assert.equal(refusal(full, { do: 'attr', at: 'a', name: 'href', value: 'https://example.org' }), null);
  assert.ok(refusal(limited, { do: 'attr', at: 'a', name: 'href', value: 'https://example.org' }));
  assert.equal(refusal(limited, { do: 'attr', at: 'p', name: 'class', value: 'done' }), null);
});

test('a PAGE line is split from the words, and bad JSON or bad actions ask for nothing', () => {
  const reply = 'Boil it [1].\nPAGE: [{"do":"show","at":"#a"},{"do":"fly","at":"#a"},{"do":"html","at":"#s","html":"<b>x</b>","where":"sideways"}]';
  const taken = takeActions(reply);
  assert.equal(taken.text, 'Boil it [1].');
  assert.deepEqual(taken.actions, [
    { do: 'show', at: '#a' },
    { do: 'html', at: '#s', html: '<b>x</b>', where: 'replace' },
  ]);
  assert.deepEqual(takeActions('Answer.\nPAGE: [{"do":"read"').actions, []);
  assert.equal(withoutActions('Answer.\nPAGE: [{"do'), 'Answer.');
  assert.deepEqual(takeActions('Just an answer.'), { text: 'Just an answer.', actions: [] });
});

const sources = [{ n: 1 }, { n: 2 }] as ChatSource[];

test('only questions with one right answer among distinct choices and a real passage are kept', () => {
  const raw = `Here you go: {"questions":[
    {"q":"How far from windows?","options":["5 feet","20 feet","Indoors"],"answer":1,"source":2,"why":"At least 20 feet."},
    {"q":"No passage","options":["a","b"],"answer":0,"source":9},
    {"q":"Answer out of range","options":["a","b"],"answer":2,"source":1},
    {"q":"Same choices","options":["a","A"],"answer":0,"source":1},
    {"q":"One choice","options":["a"],"answer":0,"source":1}
  ]}`;
  const kept = readQuiz(raw, sources);
  assert.equal(kept.length, 1);
  assert.equal(kept[0].answer, 1);
  assert.deepEqual(readQuiz('no json here', sources), []);
  assert.deepEqual(readQuiz('{"questions": "none"}', sources), []);
});

test('the score counts right answers among those answered', () => {
  const questions = [
    { q: 'a', options: ['x', 'y'], answer: 0, source: 1, picked: 0 },
    { q: 'b', options: ['x', 'y'], answer: 1, source: 1, picked: 0 },
    { q: 'c', options: ['x', 'y'], answer: 1, source: 1 },
  ];
  assert.deepEqual(quizScore({ articleId: 'a', articleTitle: 'A', questions }), { right: 1, answered: 2, of: 3 });
});
