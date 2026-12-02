const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.62.1: sign-in errors say what happened: captcha, or the server's own text.

const responses = [];
const context = {
    console: {warn: function () {}, error: function () {}},
    Promise: Promise,
    Number: Number,
    String: String,
    JSON: JSON,
    Date: Date,
    Error: Error,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    LampaYaniConfig: {apiBase: 'https://api.example', applicationToken: function () { return 'app'; }},
    Lampa: {Storage: {get: function (key, fallback) { return fallback; }, set: function () {}}},
    fetch: function () { return Promise.resolve(responses.shift()); }
};
context.window = context;
vm.runInNewContext(fs.readFileSync('src/core/auth.js', 'utf8'), context);
const Auth = context.LampaYaniAuth;

function reply(status, body) {
    return {
        ok: status >= 200 && status < 300,
        status: status,
        json: function () { return body === undefined ? Promise.reject(new Error('not json')) : Promise.resolve(body); }
    };
}

const failure = Auth.loginFailure(401, {error: 'Пользователь с таким логином не найден', error_code: 2});
assert.strictEqual(failure.captcha, false);
assert.strictEqual(failure.serverMessage, 'Пользователь с таким логином не найден');
assert.strictEqual(Auth.loginFailure(420, null).captcha, true, '420 is the captcha answer');
assert.strictEqual(Auth.loginFailure(400, {error: 'captcha', error_code: 5}).captcha, true, 'error_code 5, as the website checks');
assert.strictEqual(Auth.loginFailure(500, {error: '<b>x</b>'}).serverMessage, 'x', 'no markup in the message');

responses.push(reply(420, {error: 'Пройдите капчу', error_code: 5}));
const captcha = Auth.login('a@b.c', 'pw').then(function () {
    assert.fail('must not sign in');
}, function (error) {
    assert.strictEqual(error.captcha, true);
    assert.strictEqual(error.status, 420);
});
const broken = captcha.then(function () {
    responses.push(reply(502));
    return Auth.login('a@b.c', 'pw');
}).then(function () {
    assert.fail('must not sign in');
}, function (error) {
    assert.strictEqual(error.captcha, false);
    assert.strictEqual(error.serverMessage, '', 'a body that is not JSON leaves the general message');
});

const screen = fs.readFileSync('src/screens/ui-auth.js', 'utf8');
assert.match(screen, /if \(error && error\.captcha\) return deps\.t\('login_captcha'\);/);
assert.match(screen, /Lampa\.Noty\.show\(loginErrorText\(error\)\)/);
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
['ru', 'en', 'uk'].forEach(function (lang) {
    assert.ok(i18n.indexOf('messages.' + lang + '.login_captcha = ') >= 0, lang);
});

broken.then(function () {
    console.log('login error tests passed');
}).catch(function (error) {
    console.error(error);
    process.exit(1);
});
