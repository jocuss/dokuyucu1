const allowedOrigins = new Set([
  'https://jocuss.github.io',
  'http://localhost:8080',
  'http://127.0.0.1:8080'
]);

function jsonResponse(body: Record<string, unknown>, status: number, origin: string | null) {
  const headers = new Headers({
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Vary': 'Origin'
  });
  if (origin && allowedOrigins.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin');
  if (origin && !allowedOrigins.has(origin)) {
    return jsonResponse({ error: 'Bu kaynaktan istek kabul edilmiyor.' }, 403, null);
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin || '',
        'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Max-Age': '86400',
        'Vary': 'Origin'
      }
    });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Yalnızca POST istekleri kabul edilir.' }, 405, origin);
  }

  const projectUrl = Deno.env.get('SUPABASE_URL')?.replace(/\/+$/, '');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!projectUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Supabase Function ortam değişkenleri yapılandırılmamış.' }, 500, origin);
  }

  const authorization = request.headers.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Oturum açmanız gerekiyor.' }, 401, origin);
  }

  let action: unknown;
  let name: unknown;
  let email: unknown;
  let password: unknown;
  try {
    ({ action, name, email, password } = await request.json());
  } catch {
    return jsonResponse({ error: 'İstek gövdesi geçersiz.' }, 400, origin);
  }

  const callerResponse = await fetch(`${projectUrl}/auth/v1/user`, {
    headers: {
      apikey: anonKey,
      Authorization: authorization
    }
  });
  if (!callerResponse.ok) {
    return jsonResponse({ error: 'Oturum doğrulanamadı. Yeniden giriş yapın.' }, 401, origin);
  }

  const caller = await callerResponse.json();
  const adminEmail = (Deno.env.get('ADMIN_EMAIL') || '').trim().toLowerCase();
  const callerEmail = String(caller.email || '').trim().toLowerCase();
  const authorized = caller.app_metadata?.role === 'admin' ||
    (adminEmail !== '' && callerEmail === adminEmail);

  if (action === 'authorize') {
    return jsonResponse({ authorized }, 200, origin);
  }
  if (action !== 'create_user') {
    return jsonResponse({ error: 'İşlem türü geçersiz.' }, 400, origin);
  }
  if (!authorized) {
    return jsonResponse({ error: 'Aile hesabı oluşturma yetkiniz yok.' }, 403, origin);
  }

  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanPassword = typeof password === 'string' ? password : '';
  if (!cleanName || cleanName.length > 80) {
    return jsonResponse({ error: 'Ad Soyad 1-80 karakter arasında olmalıdır.' }, 400, origin);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 254) {
    return jsonResponse({ error: 'Geçerli bir e-posta adresi girin.' }, 400, origin);
  }
  if (cleanPassword.length < 8 || cleanPassword.length > 128) {
    return jsonResponse({ error: 'Şifre 8-128 karakter arasında olmalıdır.' }, 400, origin);
  }

  const createResponse = await fetch(`${projectUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      email: cleanEmail,
      password: cleanPassword,
      email_confirm: true,
      user_metadata: { full_name: cleanName },
      app_metadata: { role: 'family' }
    })
  });

  if (!createResponse.ok) {
    if (createResponse.status === 400 || createResponse.status === 422) {
      return jsonResponse({
        error: 'Supabase hesabı oluşturulamadı. E-posta kullanımda olabilir veya şifre politikaya uymuyor.'
      }, 409, origin);
    }
    return jsonResponse({ error: `Supabase kullanıcı oluşturma hatası (${createResponse.status}).` }, 502, origin);
  }

  const created = await createResponse.json();
  if (!created.id || !created.email) {
    return jsonResponse({ error: 'Supabase hesap oluşturdu ancak kullanıcı bilgisi alınamadı.' }, 502, origin);
  }
  return jsonResponse({
    user: {
      id: created.id,
      email: created.email
    }
  }, 201, origin);
});
