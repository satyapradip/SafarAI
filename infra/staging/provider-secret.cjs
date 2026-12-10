const { readFileSync, statSync } = require('node:fs');
const { basename } = require('node:path');

// Accept exactly one printable ASCII value with an optional LF or CRLF terminator.
// Validate before writing anything into the entrypoint's command substitution.
function readProviderSecret(file) {
  if (statSync(file).size > 4098) throw new Error('Invalid mount size');
  const value = readFileSync(file, 'latin1').replace(/\r?\n$/, '');
  if (!/^[!-~]+$/.test(value)) throw new Error('Invalid single-line value');
  switch (basename(file)) {
    case 'mistral_api_key':
    case 'gemini_api_key':
      if (value.length > 4096) throw new Error('Invalid model credential');
      break;
    case 'gmail_app_password':
      if (value.length !== 16) throw new Error('Invalid app password');
      break;
    case 'gmail_user':
    case 'recovery_email_from':
      if (!/^[A-Z0-9.!#$%&'*+/=?^_\x60{|}~-]+@(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+[A-Z]{2,63}$/i.test(value) ||
          value.length > 254 || value.indexOf('@') > 64 || value.includes('..') || value.startsWith('.') || value.includes('.@')) {
        throw new Error('Invalid mailbox');
      }
      break;
    default:
      throw new Error('Unknown mount');
  }
  return value;
}

if (require.main === module) {
  try {
    process.stdout.write(readProviderSecret(process.argv[2]));
  } catch {
    process.stderr.write('Invalid or unreadable provider secret mount.\n');
    process.exitCode = 1;
  }
}

module.exports = { readProviderSecret };
