export function imageMultipart(data, file, field = 'imageFile') {
  const body = new FormData();
  body.append('request', new Blob([JSON.stringify(data)], { type: 'application/json' }));
  if (file) body.append(field, file);
  return body;
}
