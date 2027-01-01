/** Whether a site's own headers let any other site show it in a frame. `headers` is a list of {name, value}. */
export function allowsFraming(headers) {
  const all = name => headers.filter(header => header.name.toLowerCase() === name).flatMap(header => header.value.split(/[,\n]/));
  if (all('x-frame-options').some(value => value.trim())) return false;
  const rules = all('content-security-policy').flatMap(policy => policy.split(';')).map(rule => rule.trim().toLowerCase().split(/\s+/)).filter(([name]) => name === 'frame-ancestors');
  return rules.every(([, ...sources]) => sources.some(source => source === '*' || source === 'https:'));
}
