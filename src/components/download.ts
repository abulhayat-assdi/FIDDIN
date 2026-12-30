export function download(name: string, body: string | Blob, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(typeof body === 'string' ? new Blob([body], { type: type + ';charset=utf-8' }) : body); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
