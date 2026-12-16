import React, { useEffect, useState } from 'react';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const OWNER_ID = import.meta.env.VITE_OWNER_ID;
const BUCKET = import.meta.env.VITE_BUCKET;

const LOGO_URL =
  'https://qkeqyijavwokqpuqfjoz.supabase.co/storage/v1/object/public/hb-space-media/Design_a_logo_of_the_letters_HB_only_no_other_textStyle-_Lar.jpg';

const PHONE_DISPLAY = '0907 769 4574';
const PHONE_WHATSAPP = '2349077694574';
const EMAIL = 'hbspacetechnologiesltd@gmail.com';

const TABLES = {
  news: 'news_posts',
  videos: 'video_posts',
  apps: 'new_apps',
  websites: 'new_websites',
  community: 'community_posts',
};

const NAV = [
  ['home', 'Home'],
  ['news', 'News'],
  ['videos', 'Videos'],
  ['apps', 'New Apps'],
  ['websites', 'New Websites'],
  ['community', 'Community'],
];

const visitor = () => {
  let id = localStorage.getItem('hb_space_visitor_id');
  if (!id) {
    id = 'visitor-' + Math.random().toString(36).slice(2) + Date.now();
    localStorage.setItem('hb_space_visitor_id', id);
  }
  return id;
};

async function request(path, options = {}, token = SUPABASE_KEY) {
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${token}`,
      ...(options.body instanceof FormData
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
  });
  const text = await response.text();
  let result = null;
  try {
    result = text ? JSON.parse(text) : null;
  } catch {
    result = text;
  }
  if (!response.ok) {
    throw new Error(
      result?.message ||
        result?.msg ||
        result?.error_description ||
        text ||
        'Request failed'
    );
  }
  return result;
}

async function loadContent() {
  const types = Object.entries(TABLES);
  const results = await Promise.all(
    types.map(async ([type, table]) => {
      const rows = await request(
        `/rest/v1/${table}?select=*&published=eq.true&order=created_at.desc`
      );
      return (rows || []).map((post) => ({ ...post, type }));
    })
  );
  return results
    .flat()
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

export default function App() {
  const [entered, setEntered] = useState(false);
  const [page, setPage] = useState('home');
  const [posts, setPosts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [comments, setComments] = useState([]);
  const [likes, setLikes] = useState({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(SUPABASE_KEY);
  const [loginOpen, setLoginOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [commentText, setCommentText] = useState('');
  const [busy, setBusy] = useState(false);
  const [publishPage, setPublishPage] = useState('news');
  const [form, setForm] = useState({
    title: '',
    description: '',
    link: '',
    hashtags: '',
    file: null,
  });

  const isOwner = user?.id === OWNER_ID;

  async function refresh() {
    setLoading(true);
    try {
      setPosts(await loadContent());
    } catch (error) {
      setMessage('Loading error: ' + error.message);
    }
    setLoading(false);
  }

  useEffect(() => {
    refresh();
    const savedToken = localStorage.getItem('hb_space_token');
    if (savedToken) {
      request('/auth/v1/user', {}, savedToken)
        .then((account) => {
          setUser(account);
          setToken(savedToken);
        })
        .catch(() => localStorage.removeItem('hb_space_token'));
    }
  }, []);

  async function signIn(event) {
    event.preventDefault();
    setMessage('Signing in...');
    try {
      const result = await request('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (result.user.id !== OWNER_ID) {
        setMessage('This account is not the HB Space owner account.');
        return;
      }
      setUser(result.user);
      setToken(result.access_token);
      localStorage.setItem('hb_space_token', result.access_token);
      setPassword('');
      setLoginOpen(false);
      setPage('owner');
      setMessage('Owner signed in.');
    } catch (error) {
      setMessage('Login error: ' + error.message);
    }
  }

  function signOut() {
    setUser(null);
    setToken(SUPABASE_KEY);
    localStorage.removeItem('hb_space_token');
    setPage('home');
    setMessage('Signed out.');
  }

  function keyOf(post) {
    return `${post.type}-${post.id}`;
  }

  async function deletePost(post) {
    if (!isOwner) return;
    if (!window.confirm('Delete this post permanently?')) return;
    try {
      await request(
        `/rest/v1/${TABLES[post.type]}?id=eq.${encodeURIComponent(
          String(post.id)
        )}`,
        { method: 'DELETE' },
        token
      );
      setMessage('Post deleted.');
      if (selected && keyOf(selected) === keyOf(post)) setSelected(null);
      await refresh();
    } catch (error) {
      setMessage('Delete error: ' + error.message);
    }
  }

  async function openPost(post) {
    setSelected(post);
    setComments([]);
    setCommentText('');
    try {
      const [commentRows, likeRows] = await Promise.all([
        request(
          `/rest/v1/post_comments?select=*&post_type=eq.${
            post.type
          }&post_id=eq.${encodeURIComponent(
            String(post.id)
          )}&order=created_at.asc`
        ),
        request(
          `/rest/v1/post_likes?select=id&post_type=eq.${
            post.type
          }&post_id=eq.${encodeURIComponent(String(post.id))}`
        ),
      ]);
      setComments(commentRows || []);
      setLikes((old) => ({ ...old, [keyOf(post)]: likeRows?.length || 0 }));
    } catch (error) {
      setMessage('Post interaction error: ' + error.message);
    }
  }

  async function likePost(post) {
    const id = visitor();
    const key = keyOf(post);
    try {
      const existing = await request(
        `/rest/v1/post_likes?select=id&post_type=eq.${
          post.type
        }&post_id=eq.${encodeURIComponent(
          String(post.id)
        )}&visitor_id=eq.${encodeURIComponent(id)}`
      );
      if (existing?.length) {
        await request(`/rest/v1/post_likes?id=eq.${existing[0].id}`, {
          method: 'DELETE',
        });
        setLikes((old) => ({
          ...old,
          [key]: Math.max(0, (old[key] || 1) - 1),
        }));
      } else {
        await request('/rest/v1/post_likes', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            post_type: post.type,
            post_id: String(post.id),
            visitor_id: id,
          }),
        });
        setLikes((old) => ({ ...old, [key]: (old[key] || 0) + 1 }));
      }
    } catch (error) {
      setMessage('Like error: ' + error.message);
    }
  }

  async function addComment(event) {
    event.preventDefault();
    if (!selected || !commentText.trim()) return;
    try {
      const result = await request('/rest/v1/post_comments?select=*', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          post_type: selected.type,
          post_id: String(selected.id),
          visitor_id: visitor(),
          comment: commentText.trim(),
        }),
      });
      setComments((old) => [...old, ...result]);
      setCommentText('');
    } catch (error) {
      setMessage('Comment error: ' + error.message);
    }
  }

  async function sharePost(post) {
    const url = `${window.location.origin}${
      window.location.pathname
    }?post=${keyOf(post)}`;
    try {
      if (navigator.share)
        await navigator.share({
          title: post.title,
          text: post.description,
          url,
        });
      else {
        await navigator.clipboard.writeText(url);
        setMessage('Post link copied.');
      }
    } catch (error) {
      if (error.name !== 'AbortError') setMessage('Could not share this post.');
    }
  }

  async function publish(event) {
    event.preventDefault();
    if (!isOwner) return;
    const cat = publishPage;
    if (!TABLES[cat]) {
      setMessage('Choose a category.');
      return;
    }
    if (!form.title.trim() || !form.description.trim()) {
      setMessage('Enter a title and description.');
      return;
    }
    if (
      cat === 'videos' &&
      (!form.file || !form.file.type.startsWith('video/'))
    ) {
      setMessage('Choose a video file.');
      return;
    }
    if (
      cat === 'news' &&
      (!form.file || !form.file.type.startsWith('image/'))
    ) {
      setMessage('Choose an image file for News.');
      return;
    }
    if (cat === 'community' && !form.file && !form.link.trim()) {
      setMessage('Add a picture or a link for Community.');
      return;
    }

    setBusy(true);
    setMessage('Publishing...');
    try {
      let mediaUrl = null;
      if (form.file) {
        const safeName = form.file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
        const filePath = `${cat}/${Date.now()}-${safeName}`;
        await request(
          `/storage/v1/object/${BUCKET}/${filePath}`,
          {
            method: 'POST',
            headers: { 'x-upsert': 'false' },
            body: form.file,
          },
          token
        );
        mediaUrl = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${filePath}`;
      }
      const record = {
        title: form.title.trim(),
        description: form.description.trim(),
        hashtags: form.hashtags
          .split(/[,\s]+/)
          .map((x) => x.replace(/^#/, ''))
          .filter(Boolean),
        published: true,
        created_by: user.id,
      };
      if (cat === 'news') {
        record.image_url = mediaUrl;
        record.link = form.link.trim() || null;
      }
      if (cat === 'videos') record.video_url = mediaUrl;
      if (cat === 'apps' || cat === 'websites') {
        record.link = form.link.trim();
        record.image_url = mediaUrl;
      }
      if (cat === 'community') {
        record.image_url = mediaUrl;
        record.link = form.link.trim() || null;
      }

      await request(
        `/rest/v1/${TABLES[cat]}`,
        {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify(record),
        },
        token
      );

      setForm({
        title: '',
        description: '',
        link: '',
        hashtags: '',
        file: null,
      });
      setMessage('Post published successfully.');
      await refresh();
    } catch (error) {
      setMessage('Publish error: ' + error.message);
    }
    setBusy(false);
  }

  const navItems = isOwner ? [...NAV, ['owner', 'Owner']] : NAV;

  const visiblePosts = posts.filter((post) => {
    const rightPage = page === 'home' || post.type === page;
    if (!rightPage) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    const haystack = [
      post.title || '',
      post.description || '',
      ...(Array.isArray(post.hashtags) ? post.hashtags : []),
    ]
      .join(' ')
      .toLowerCase();
    return term
      .split(/\s+/)
      .every((word) => haystack.includes(word.replace(/^#/, '')));
  });

  useEffect(() => {
    if (!posts.length) return;
    const requested = new URLSearchParams(window.location.search).get('post');
    if (!requested) return;
    const match = posts.find((post) => keyOf(post) === requested);
    if (match) openPost(match);
  }, [posts]);

  const css = `
    *{box-sizing:border-box}
    body{margin:0;background:#101828;color:#f5f7fb;font-family:Arial,sans-serif}
    button,input,textarea{font:inherit}
    button{cursor:pointer}
    a{color:inherit}
    .wrap{min-height:100vh;background:#101828}
    .welcome{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;background:radial-gradient(ellipse at center,#16415a,#101828 65%)}
    .logo-img-welcome{width:150px;height:auto;margin-bottom:12px}
    .logo-img-header{height:32px;width:auto;display:block}
    .welcome h1{font-size:clamp(32px,6vw,50px);margin:10px}
    .welcome p{font-size:13px;color:#aebbd0;line-height:1.7;max-width:440px}
    .primary{border:0;border-radius:7px;background:#00d4ff;color:#071421;padding:11px 17px;font-size:12px;font-weight:bold;text-decoration:none;display:inline-block}
    .explore{margin-top:20px;padding:14px 22px}
    .quiet{background:none;border:0;color:#b9c7d8;font-size:11px;margin-top:18px}
    .header{height:58px;padding:0 5%;border-bottom:1px solid #293950;display:flex;align-items:center;justify-content:space-between}
    .brand{background:none;border:0;padding:0}
    .toplink{background:none;border:0;color:#bdc9d9;font-size:11px;margin-left:12px}
    .nav{display:flex;gap:4px;padding:0 5%;overflow:auto;border-bottom:1px solid #293950}
    .nav button{white-space:nowrap;background:none;border:0;border-bottom:2px solid transparent;padding:13px 11px;color:#aebbd0;font-size:12px}
    .nav button.active{color:#00d4ff;border-color:#00d4ff}
    .main{width:92%;max-width:1100px;margin:auto;padding:24px 0 55px}
    .heading h1{font-size:26px;margin:7px 0}
    .heading p{font-size:11px;color:#9eafc4}
    .eyebrow{font-size:10px;letter-spacing:2px;color:#00d4ff}
    .search,.field{width:100%;padding:11px;border:1px solid #30415a;border-radius:7px;background:#17243a;color:white;font-size:12px;margin:12px 0;outline:none}
    .panel{padding:16px;background:#142137;border:1px solid #30415a;border-radius:9px;margin:18px 0}
    .panel h3{font-size:15px;margin:0 0 8px}
    .panel form{display:grid;gap:8px}
    textarea.field{min-height:85px}
    .muted{font-size:11px;color:#9eafc4}
    .cat-picker{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
    .cat-picker button{padding:8px 12px;border:1px solid #40516a;border-radius:6px;background:#1b2b43;color:#bdc9d9;font-size:11px}
    .cat-picker button.active{background:#00d4ff;color:#071421;border-color:#00d4ff;font-weight:bold}
    .grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
    .card{background:#17243a;border:1px solid #2b3e58;border-radius:9px;overflow:hidden;cursor:pointer}
    .card img,.thumb,.card video{display:block;width:100%;height:155px;object-fit:cover;background:#0b1423}
    .placeholder{height:155px;display:grid;place-items:center;background:#183b56;color:#00d4ff;font-size:28px;font-weight:bold}
    .cardbody{padding:12px}
    .category{font-size:9px;color:#00d4ff;text-transform:uppercase;letter-spacing:1px}
    .card h3{font-size:14px;margin:7px 0}
    .card p{font-size:11px;line-height:1.6;color:#b4c2d4;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
    .open{color:#00d4ff;font-size:11px}
    .empty{padding:30px;text-align:center;border:1px solid #2b3e58;border-radius:8px;color:#aebbd0;font-size:12px}
    .notice{font-size:12px;color:#00d4ff;margin:12px 0}
    .overlay{position:fixed;inset:0;z-index:20;background:#050b14ed;overflow:auto;padding:22px 12px;display:flex;justify-content:center;align-items:flex-start}
    .modal{position:relative;background:#142137;border:1px solid #34465e;border-radius:10px;padding:20px;width:min(720px,100%);margin:auto}
    .close{float:right;border:0;background:none;color:white;font-size:25px}
    .modal h2{font-size:22px}
    .detail-media{width:100%;max-height:75vh;object-fit:contain;background:#080f1c;border-radius:7px;display:block;margin:0 auto}
    .description{white-space:pre-wrap;color:#d0d9e7;font-size:13px;line-height:1.8}
    .actions{display:flex;gap:9px;border-top:1px solid #30415a;border-bottom:1px solid #30415a;padding:12px 0;margin:15px 0}
    .actions button{padding:9px 13px;border:1px solid #40516a;border-radius:6px;background:#1b2b43;color:white;font-size:12px}
    .comment{padding:10px 0;border-bottom:1px solid #30415a;font-size:12px}
    .comment small{display:block;color:#8fa1b8;margin-top:5px}
    .login{width:min(390px,100%)}
    .feed{display:grid;gap:14px}
    .feed .card{display:grid;grid-template-columns:220px 1fr}
    .feed .card img,.feed .thumb,.feed .card video,.feed .placeholder{height:150px}
    .fullscreen{position:fixed;inset:0;z-index:30;background:#101828;overflow-y:auto}
    .fs-bar{position:sticky;top:0;z-index:5;background:#101828;border-bottom:1px solid #293950;padding:12px 5%}
    .fs-back{background:none;border:0;color:#00d4ff;font-size:14px;font-weight:bold;padding:0}
    .fs-content{width:92%;max-width:1100px;margin:auto;padding:20px 0 60px}
    .profile-row{display:flex;align-items:center;gap:6px;background:#142137;border:1px solid #30415a;border-radius:6px;padding:5px 7px;margin:4px 0 10px;flex-wrap:nowrap;overflow-x:auto}
    .profile-row img{width:24px;height:24px;object-fit:cover;border-radius:4px;background:#0b1423;flex-shrink:0}
    .profile-row .pname{font-size:11px;font-weight:bold;white-space:nowrap;flex-shrink:0}
    .profile-row .pbtn{border:0;border-radius:5px;padding:4px 8px;font-size:10px;font-weight:bold;text-decoration:none;display:inline-block;white-space:nowrap;flex-shrink:0}
    .pbtn-wa{background:#25D366;color:#062b12}
    .pbtn-contact{background:#00d4ff;color:#071421}
    .contact-card{background:#142137;border:1px solid #30415a;border-radius:10px;padding:20px;margin:18px 0}
    .contact-card h3{margin:0 0 12px;font-size:15px}
    .contact-row{display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid #24344d;font-size:13px}
    .contact-row:last-child{border-bottom:0}
    .contact-row .label{color:#9eafc4;font-size:11px;text-transform:uppercase;letter-spacing:1px;min-width:70px}
    .contact-row a{color:#00d4ff;text-decoration:none}
    .contact-row a:hover{text-decoration:underline}
    .about-card{background:#142137;border:1px solid #30415a;border-radius:10px;padding:22px;margin:14px 0}
    .about-card h2{margin:0 0 6px;font-size:20px}
    .about-card h3{margin:18px 0 8px;font-size:14px;color:#00d4ff}
    .about-card p{color:#d0d9e7;font-size:13px;line-height:1.8;margin:8px 0}
    .about-card .tagline{color:#00d4ff;font-style:italic;font-size:13px;margin-bottom:14px}
    .owner-list{display:grid;gap:8px;margin-top:8px}
    .owner-item{display:flex;align-items:center;gap:8px;background:#17243a;border:1px solid #2b3e58;border-radius:7px;padding:8px 10px}
    .owner-item .oi-title{flex:1;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .owner-item .oi-cat{font-size:9px;color:#00d4ff;text-transform:uppercase;letter-spacing:1px;flex-shrink:0}
    .owner-item .oi-del{background:#3a1620;border:1px solid #7a2a3a;color:#ff8a9c;border-radius:5px;padding:4px 9px;font-size:10px;font-weight:bold;flex-shrink:0}
    .owner-item .oi-del:hover{background:#5a1f2c}
    @media(max-width:720px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.feed .card{grid-template-columns:1fr}.feed .card img,.feed .thumb,.feed .card video,.feed .placeholder{height:190px}}
    @media(max-width:480px){.grid{grid-template-columns:1fr}.main{width:90%}}
  `;

  return (
    <div className="wrap">
      <style>{css}</style>

      {!entered ? (
        <main className="welcome">
          <img className="logo-img-welcome" src={LOGO_URL} alt="HB Space" />
          <div className="eyebrow">YOUR WORLD. YOUR DISCOVERY.</div>
          <h1>Welcome to HB Space</h1>
          <p>
            Discover news, videos, applications, community and websites in one
            place.
          </p>
          <button className="primary explore" onClick={() => setEntered(true)}>
            Explore HB Space →
          </button>
          <button className="quiet" onClick={() => setLoginOpen(true)}>
            Admin Login
          </button>
        </main>
      ) : (
        <>
          <header className="header">
            <button className="brand" onClick={() => setPage('home')}>
              <img className="logo-img-header" src={LOGO_URL} alt="HB Space" />
            </button>
            <div>
              <button
                className="toplink"
                onClick={() => {
                  setPage('about');
                  setSearch('');
                }}
              >
                About
              </button>
              <button
                className="toplink"
                onClick={() => {
                  setPage('contact');
                  setSearch('');
                }}
              >
                Contact Us
              </button>
              <button className="toplink" onClick={() => setLoginOpen(true)}>
                {isOwner ? 'Owner' : 'Admin Login'}
              </button>
            </div>
          </header>

          <nav className="nav">
            {navItems.map(([id, label]) => (
              <button
                key={id}
                className={page === id ? 'active' : ''}
                onClick={() => {
                  setPage(id);
                  setSearch('');
                }}
              >
                {label}
              </button>
            ))}
          </nav>

          <main className="main">
            {page === 'about' ? (
              <>
                <section className="heading">
                  <div className="eyebrow">ABOUT US</div>
                  <h1>HB Space Technologies Ltd</h1>
                </section>

                <div className="about-card">
                  <h2>Building the Future from Nsukka to the World.</h2>
                  <p className="tagline">HB Space Technologies Ltd — Our Story</p>

                  <p>
                    HB Space Technologies Ltd is an upcoming Nigerian technology
                    company founded by Chukwudera Victor Ugwu (HappyB Comedy).
                    Based in Nsukka, Enugu State, we are building an ecosystem of
                    digital products designed to solve real problems and help
                    people across the world.
                  </p>

                  <p>
                    We are not just a tech company — we are a vision. Our
                    mission is to create tools people use every single day:
                    social media platforms, AI assistants, e-commerce stores,
                    educational apps, healthcare tools, games, and more.
                  </p>

                  <h3>What we are building</h3>
                  <p>
                    Under HB Space, we are developing <strong>21 projects</strong>.
                    Our first projects include <strong>VICTAIN</strong>, a
                    global creator platform where people can upload videos,
                    connect, and earn; and <strong>HB Accessories</strong>, an
                    online tech store delivering quality phones, chargers, and
                    gadgets in Nigeria.
                  </p>

                  <h3>Our belief</h3>
                  <p>
                    We believe great technology can come from anywhere. From our
                    base in Nsukka, we are proving that African innovation can
                    compete on a global stage.
                  </p>

                  <h3>Founder &amp; CEO</h3>
                  <p>
                    Our Founder &amp; CEO, <strong>Chukwudera Victor Ugwu</strong>,
                    is a first-year Music student at the University of Nigeria,
                    Nsukka (UNN), a comedian, content creator, and entrepreneur.
                    His passion for creativity and business is the driving force
                    behind HB Space.
                  </p>

                  <p>
                    We are here to stay. We are here to build. We are{' '}
                    <strong>HB Space Technologies Ltd.</strong>
                  </p>

                  <h3>Get in touch</h3>
                  <p>
                    📞 WhatsApp:{' '}
                    <a
                      href={`https://wa.me/${PHONE_WHATSAPP}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#00d4ff' }}
                    >
                      {PHONE_DISPLAY}
                    </a>
                    <br />
                    📧 Email:{' '}
                    <a
                      href={`mailto:${EMAIL}`}
                      style={{ color: '#00d4ff' }}
                    >
                      {EMAIL}
                    </a>
                  </p>

                  <p style={{ color: '#00d4ff', fontSize: 12, marginTop: 16 }}>
                    #HBSpace #HBSpaceTechnologies #TechFromNigeria #VICTAIN
                    #HBAccessories #Innovation #AfricanTech
                  </p>
                </div>
              </>
            ) : page === 'contact' ? (
              <>
                <section className="heading">
                  <div className="eyebrow">GET IN TOUCH</div>
                  <h1>Contact</h1>
                  <p>We are here to help. Reach out anytime.</p>
                </section>

                <div className="contact-card">
                  <h3>Reach us</h3>
                  <div className="contact-row">
                    <span className="label">Phone</span>
                    <a href={`tel:+${PHONE_WHATSAPP}`}>{PHONE_DISPLAY}</a>
                  </div>
                  <div className="contact-row">
                    <span className="label">Email</span>
                    <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
                  </div>
                  <div className="contact-row">
                    <span className="label">WhatsApp</span>
                    <a
                      className="pbtn pbtn-wa"
                      href={`https://wa.me/${PHONE_WHATSAPP}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Chat on WhatsApp
                    </a>
                  </div>
                </div>
              </>
            ) : page === 'owner' && isOwner ? (
              <>
                <section className="heading">
                  <div className="eyebrow">OWNER PANEL</div>
                  <h1>Publish Content</h1>
                  <p>Choose a category, fill the form, publish.</p>
                </section>

                {message && <p className="notice">{message}</p>}

                <section className="panel">
                  <h3>Publish content</h3>
                  <div className="cat-picker">
                    {Object.keys(TABLES).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={publishPage === cat ? 'active' : ''}
                        onClick={() => setPublishPage(cat)}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={publish}>
                    <input
                      className="field"
                      placeholder="Title or name"
                      value={form.title}
                      onChange={(e) =>
                        setForm({ ...form, title: e.target.value })
                      }
                      required
                    />
                    <textarea
                      className="field"
                      placeholder="Write the full description..."
                      value={form.description}
                      onChange={(e) =>
                        setForm({ ...form, description: e.target.value })
                      }
                      required
                    />
                    {(publishPage === 'news' ||
                      publishPage === 'community' ||
                      publishPage === 'apps' ||
                      publishPage === 'websites') && (
                      <input
                        className="field"
                        type="file"
                        accept="image/*"
                        onChange={(e) =>
                          setForm({
                            ...form,
                            file: e.target.files?.[0] || null,
                          })
                        }
                      />
                    )}
                    {publishPage === 'videos' && (
                      <input
                        className="field"
                        type="file"
                        accept="video/*"
                        onChange={(e) =>
                          setForm({
                            ...form,
                            file: e.target.files?.[0] || null,
                          })
                        }
                      />
                    )}
                    {(publishPage === 'apps' ||
                      publishPage === 'websites' ||
                      publishPage === 'community' ||
                      publishPage === 'news') && (
                      <input
                        className="field"
                        placeholder="https://... (optional link)"
                        value={form.link}
                        onChange={(e) =>
                          setForm({ ...form, link: e.target.value })
                        }
                      />
                    )}
                    <input
                      className="field"
                      placeholder="#hashtags separated by spaces"
                      value={form.hashtags}
                      onChange={(e) =>
                        setForm({ ...form, hashtags: e.target.value })
                      }
                    />
                    <button className="primary" disabled={busy}>
                      {busy ? 'Publishing...' : 'Publish'}
                    </button>
                  </form>
                  <button className="quiet" onClick={signOut}>
                    Sign out
                  </button>
                </section>

                <section className="panel">
                  <h3>All posts ({posts.length})</h3>
                  <p className="muted">Delete a post permanently.</p>
                  {posts.length === 0 ? (
                    <p className="muted">No posts yet.</p>
                  ) : (
                    <div className="owner-list">
                      {posts.map((post) => (
                        <div className="owner-item" key={keyOf(post)}>
                          <span className="oi-cat">{post.type}</span>
                          <span className="oi-title">{post.title}</span>
                          <button
                            className="oi-del"
                            onClick={() => deletePost(post)}
                          >
                            Delete
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            ) : (
              <>
                {page === 'home' && (
                  <section className="profile-row">
                    <img src={LOGO_URL} alt="HB Space" />
                    <span className="pname">HB Space Technologies Ltd</span>
                    <a
                      className="pbtn pbtn-wa"
                      href={`https://wa.me/${PHONE_WHATSAPP}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      WhatsApp
                    </a>
                    <button
                      className="pbtn pbtn-contact"
                      onClick={() => setPage('contact')}
                    >
                      Contact
                    </button>
                    <button
                      className="pbtn pbtn-contact"
                      onClick={() => setPage('about')}
                    >
                      About
                    </button>
                  </section>
                )}

                <section className="heading">
                  <div className="eyebrow">EXPLORE HB SPACE</div>
                  <h1>{NAV.find(([id]) => id === page)?.[1] || 'Home'}</h1>
                  <p>
                    Discover updates, ideas, videos, community and useful links.
                  </p>
                </section>

                <input
                  className="search"
                  placeholder="Search posts and #hashtags..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />

                {message && <p className="notice">{message}</p>}

                {loading ? (
                  <p className="muted">Loading content...</p>
                ) : visiblePosts.length === 0 ? (
                  <div className="empty">No posts found.</div>
                ) : page === 'home' ? (
                  <section className="feed">
                    {visiblePosts.map((post) => (
                      <article
                        className="card"
                        key={keyOf(post)}
                        onClick={() => openPost(post)}
                      >
                        {post.type === 'videos' && post.video_url ? (
                          <div
                            className="thumb"
                            style={{ position: 'relative' }}
                          >
                            <video
                              src={post.video_url}
                              muted
                              preload="metadata"
                            />
                            <span
                              style={{
                                position: 'absolute',
                                top: '42%',
                                left: '46%',
                                color: 'white',
                                fontSize: 25,
                              }}
                            >
                              ▶
                            </span>
                          </div>
                        ) : post.image_url ? (
                          <img src={post.image_url} alt={post.title} />
                        ) : (
                          <div className="placeholder">
                            {post.type.toUpperCase()}
                          </div>
                        )}
                        <div className="cardbody">
                          <div className="category">{post.type}</div>
                          <h3>{post.title}</h3>
                          <p>{post.description}</p>
                          <span className="open">Open post →</span>
                        </div>
                      </article>
                    ))}
                  </section>
                ) : (
                  <section className="grid">
                    {visiblePosts.map((post) => (
                      <article
                        className="card"
                        key={keyOf(post)}
                        onClick={() => openPost(post)}
                      >
                        {post.type === 'videos' && post.video_url ? (
                          <div
                            className="thumb"
                            style={{ position: 'relative' }}
                          >
                            <video
                              src={post.video_url}
                              muted
                              preload="metadata"
                            />
                            <span
                              style={{
                                position: 'absolute',
                                top: '42%',
                                left: '46%',
                                color: 'white',
                                fontSize: 25,
                              }}
                            >
                              ▶
                            </span>
                          </div>
                        ) : post.image_url ? (
                          <img src={post.image_url} alt={post.title} />
                        ) : (
                          <div className="placeholder">
                            {post.type.toUpperCase()}
                          </div>
                        )}
                        <div className="cardbody">
                          <div className="category">{post.type}</div>
                          <h3>{post.title}</h3>
                          <p>{post.description}</p>
                          <span className="open">Open post →</span>
                        </div>
                      </article>
                    ))}
                  </section>
                )}
              </>
            )}
          </main>
        </>
      )}

      {selected && (
        <div className="fullscreen">
          <div className="fs-bar">
            <button className="fs-back" onClick={() => setSelected(null)}>
              ← Back
            </button>
          </div>
          <article className="fs-content">
            <div className="category">{selected.type}</div>
            <h2>{selected.title}</h2>
            {selected.video_url && (
              <video
                className="detail-media"
                src={selected.video_url}
                controls
                playsInline
              />
            )}
            {selected.image_url && (
              <img
                className="detail-media"
                src={selected.image_url}
                alt={selected.title}
              />
            )}
            <p className="description">{selected.description}</p>
            {selected.hashtags?.length > 0 && (
              <p className="notice">
                {selected.hashtags.map((tag) => '#' + tag).join(' ')}
              </p>
            )}
            {selected.link && (
              <p>
                <a
                  style={{ color: '#00d4ff' }}
                  href={selected.link}
                  target="_blank"
                  rel="noreferrer"
                >
                  Visit link
                </a>
              </p>
            )}
            <div className="actions">
              <button onClick={() => likePost(selected)}>
                ♥ Like · {likes[keyOf(selected)] || 0}
              </button>
              <button onClick={() => sharePost(selected)}>↗ Share</button>
            </div>
            <h3>Comments ({comments.length})</h3>
            <form onSubmit={addComment}>
              <input
                className="field"
                placeholder="Write a comment..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
              />
              <button className="primary">Send comment</button>
            </form>
            {comments.map((comment) => (
              <div className="comment" key={comment.id}>
                {comment.comment}
                <small>{new Date(comment.created_at).toLocaleString()}</small>
              </div>
            ))}
          </article>
        </div>
      )}

      {loginOpen && (
        <div className="overlay" onClick={() => setLoginOpen(false)}>
          <section className="modal login" onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => setLoginOpen(false)}>
              ×
            </button>
            <h2>HB Space Admin Login</h2>
            {isOwner ? (
              <>
                <p>You are signed in as the owner.</p>
                <button className="primary" onClick={signOut}>
                  Sign out
                </button>
              </>
            ) : (
              <form onSubmit={signIn}>
                <input
                  className="field"
                  type="email"
                  placeholder="Owner email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <input
                  className="field"
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button className="primary">Sign in</button>
              </form>
            )}
            {message && <p className="notice">{message}</p>}
          </section>
        </div>
      )}
    </div>
  );
}
