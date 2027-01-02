export const generatedSiteDesigns = `
.site-header .wrap{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:16px 24px;padding-block:15px}
.brand{overflow-wrap:anywhere}.site-menu{display:flex;align-items:center;gap:17px;font-size:13px;font-weight:700}.site-menu a{text-decoration:none}.site-menu a[aria-current=page],.site-menu a:hover{text-decoration:underline;text-underline-offset:4px}.site-menu details{position:relative;padding:0;border:0;background:none}.site-menu summary{white-space:nowrap;cursor:pointer}.site-menu .menu-links{position:absolute;z-index:4;top:calc(100% + 8px);min-width:175px;width:max-content;max-width:245px;max-height:40vh;overflow:auto;display:grid;gap:3px;padding:8px;background:#fff;color:#202723;border:1px solid #ddd;box-shadow:0 12px 24px #0003}.site-menu .menu-links a{display:block;padding:5px 8px;overflow-wrap:anywhere}.site-menu details:last-of-type .menu-links{right:0}.site-header .call{justify-self:end}
.hero{position:relative;isolation:isolate}.hero .wrap{position:relative}.hero .hero-background{position:absolute;inset:0;margin:0;border-radius:0;width:100%;height:100%;max-height:none;object-fit:cover;object-position:center;z-index:-2}.hero.has-photo::before{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#111b1ce8,#141d2088 62%,#10171650)}
.hero-copy{min-width:0;overflow-wrap:anywhere}.hero-copy h1{text-wrap:balance}.hero-copy p{max-width:54ch}.hero-actions{display:flex;flex-wrap:wrap;align-items:center;gap:14px;margin-top:18px}.hero-actions a{font-weight:700;text-underline-offset:4px}.hero .quote-link{background:transparent;border:1px solid currentColor;color:inherit;white-space:normal}.hero form{scroll-margin-top:145px}.hero .hero-media{display:block;width:100%;max-height:360px;object-fit:cover;margin:0}
.service img{display:block;width:100%;height:clamp(125px,18vw,220px);object-fit:cover;margin-bottom:12px;border-radius:4px}.service p:empty{display:none}
/* Full-width photography and a clean, bright masthead for residential service sites. */
.split .site-header{background:#fff;color:var(--ink);border-bottom:1px solid #dce2de}.split .hero{padding-block:clamp(36px,7vw,90px);background:var(--hero)}.split .hero .wrap{grid-template-columns:minmax(0,1.35fr) minmax(255px,.8fr);align-items:center;gap:clamp(20px,5vw,65px)}.split .hero.has-photo{color:#fff}.split .hero form{padding:clamp(16px,3vw,29px);border-top:5px solid var(--accent);border-radius:6px;background:var(--light)}.split .hero h1{font-family:system-ui,sans-serif;font-size:clamp(33px,5.1vw,60px);letter-spacing:-.045em;font-weight:800}.split .section:first-child{border-bottom:1px solid #dce2de}.split .footer-brand{border-left:3px solid var(--accent);padding-left:14px}
/* Portfolio sites use warm materials, an offset editorial panel and early project work. */
.project .site-header{background:#2d2320}.project .brand img{border-radius:0}.project .site-header .call,.project .primary{border-radius:0}.project .hero{background:var(--hero);padding-block:clamp(25px,5vw,65px);text-align:left}.project .hero.has-photo::before{background:linear-gradient(90deg,#26150f60,#23160e28 45%,#170e0a80)}.project .hero .wrap{max-width:1120px;grid-template-columns:minmax(0,1.25fr) minmax(250px,.75fr);gap:clamp(16px,6vw,90px);align-items:center}.project .hero-copy{background:#fcf7ec;color:#33241d;border-left:5px solid var(--accent);padding:clamp(18px,3vw,36px);box-shadow:0 12px 32px #1b120f27}.project .hero h1{font-size:clamp(33px,5vw,65px);letter-spacing:-.045em}.project .hero-copy p,.project .hero img{margin:14px 0}.project .hero .hero-background{margin:0}.project .hero form{width:100%;margin:0;padding:clamp(15px,2.8vw,26px);border-radius:0;background:#392a24;color:#fff;border:1px solid #ffffff67}.project form small{color:#f5e4d8}.project form input,.project form select,.project form textarea{color:#33241d;border-radius:0}.project .section{border-bottom:1px solid #d9cbc0}.project .projects img,.project .service,.project .service img{border-radius:0}.project footer .wrap{display:grid;gap:13px}.project footer nav{border-top:1px solid #ffffff50;padding-top:14px}
/* Call-first sites pair an industrial photo panel with a horizontal intake strip. */
.response .site-header{border-bottom:3px solid var(--accent)}.response .site-header .call,.response .hero-actions .call{border-radius:3px}.response .hero{padding-block:clamp(23px,4vw,48px);background:var(--hero)}.response .hero .wrap{grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);align-items:center;gap:clamp(14px,4vw,46px)}.response .hero:not(.has-photo) .hero-media{background:var(--tint)}.response .hero .hero-media{aspect-ratio:16/10;border-radius:0;border-right:6px solid var(--accent)}.response .hero h1{font-size:clamp(31px,5vw,62px)}.response .hero .hero-actions>.call{font-size:16px}.response .quote-band{background:var(--accent);padding-block:13px}.response .quote-band form{padding:14px;border-radius:0;display:grid;grid-template-columns:repeat(2,minmax(90px,1fr)) minmax(135px,1.2fr) auto;align-items:end;gap:9px 12px;border:0}.response .quote-band form h2,.response .quote-band form small{grid-column:1/-1}.response .quote-band textarea{min-height:35px}.response .quote-band .primary{border-radius:3px;margin-bottom:1px}.response .service{border:0;border-left:4px solid var(--accent);border-radius:2px}.response footer .footer-brand{font-weight:800}
.response .hero.no-media .wrap{grid-template-columns:minmax(0,1fr)}
.site-header .quote-link{justify-self:end}
.hero-copy p:empty{display:none}
/* Tree services use a light lead section, a wide photo, and a separate intake panel. */
.canopy .site-header,.canopy footer{background:var(--header)}
.canopy .site-header .call,.canopy .site-header .quote-link{border-radius:2px}
.canopy .hero{padding:0;color:var(--ink);background:var(--hero)}
.canopy .hero .wrap{grid-template-columns:minmax(0,.85fr) minmax(0,1.15fr);align-items:stretch;gap:0;max-width:1350px;padding-inline:0}
.canopy .hero.no-media .wrap{grid-template-columns:1fr;max-width:1120px}
.canopy .hero-copy{align-self:center;padding:clamp(30px,5vw,76px)}
.canopy .hero h1{font-size:clamp(34px,5.6vw,72px);letter-spacing:-.045em;text-wrap:initial}
.canopy .hero-media{height:100%;min-height:350px;max-height:540px;border-radius:0;object-position:62% center}
.canopy .quote-band{background:var(--header);padding:20px 0}
.canopy .quote-band form{background:var(--light);border-radius:2px;padding:18px 22px;grid-template-columns:repeat(2,minmax(0,.7fr)) minmax(0,1fr) auto;align-items:end;gap:10px 15px}
.canopy .quote-band h2,.canopy .quote-band small{grid-column:1/-1}
.canopy .quote-band .primary,.canopy .quote-band :is(input,select,textarea){border-radius:2px}
.canopy .quote-band textarea{height:38px}
.canopy .links{grid-template-columns:repeat(3,minmax(0,1fr))}
.canopy .service{border-radius:0;background:transparent;border:0;border-top:3px solid var(--accent);padding:17px 0}
.canopy footer nav a{text-underline-offset:4px}
.project-trust{background:#2d2320;color:#fff;padding:12px 0;font-size:13px}.project-trust .wrap{display:flex;gap:15px;align-items:center;justify-content:space-between;flex-wrap:wrap}.project-trust a{text-underline-offset:4px}
@media(max-width:780px){.site-header .wrap{grid-template-columns:minmax(0,1fr) auto;gap:8px 14px}.site-menu{grid-column:1/-1;grid-row:2;font-size:12px;gap:14px;flex-wrap:wrap}.site-menu details:last-of-type .menu-links{right:auto}.response .quote-band form{grid-template-columns:repeat(2,minmax(0,1fr))}.response .quote-band form label:last-of-type{grid-column:1/-1}}
@media(max-width:650px){.split .hero .wrap,.project .hero .wrap,.response .hero .wrap{grid-template-columns:minmax(0,1fr)}.split .hero .wrap,.project .hero .wrap{gap:17px}.response .hero .hero-media{max-height:200px}.project .hero.has-photo::before{background:#21150e60}.hero .wrap{padding-inline:17px}.site-menu .menu-links{min-width:145px;max-width:180px}.hero h1{line-height:1.08}.response .quote-band .primary{justify-self:start}}
@media(max-width:360px){.site-menu{gap:9px}.brand img{max-width:70px}.site-header .call{white-space:normal}.site-menu .menu-links{max-width:150px}}
@media(max-width:710px){
  .canopy .hero .wrap,.canopy .links{grid-template-columns:1fr}
  .canopy .hero-media{height:230px;min-height:0}
  .canopy .quote-band form{grid-template-columns:1fr 1fr}
  .canopy .quote-band label:last-of-type{grid-column:1/-1}
}
@media(max-width:360px){.site-header .quote-link{white-space:normal;padding-inline:8px}}
.reviews .review-quote{max-width:70ch;margin:0 0 14px;padding:18px 20px;border-left:4px solid var(--accent);background:#fff}.reviews blockquote{font-size:18px}.reviews figcaption{font-size:13px;font-weight:700}.reviews>a{display:inline-block;text-underline-offset:4px}
@media(max-width:540px){
  .site-menu{position:relative;gap:5px 14px;border-top:1px solid currentColor;padding-top:4px}
  .site-menu>a,.site-menu summary{display:flex;align-items:center;min-height:42px}
  .site-menu summary::after{content:'▾';margin-left:4px}.site-menu details{position:static}
  .site-menu .menu-links,.site-menu details:last-of-type .menu-links{left:0;right:0;top:100%;width:auto;max-width:none;box-sizing:border-box}
  .site-menu .menu-links a{padding-block:11px}
}
`
