(() => {
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  /* -------------------------------------------------
   * Navbar Scroll State & Scroll Progress Bar
   * ------------------------------------------------- */
  const navbar = $("#navbar");
  const scrollProgress = $("#scrollProgress");

  const updateScrollUI = () => {
    const y = window.scrollY;
    navbar?.classList.toggle("scrolled", y > 24);
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const pct = maxScroll > 0 ? Math.min(100, (y / maxScroll) * 100) : 0;
    if (scrollProgress) scrollProgress.style.width = `${pct}%`;
  };
  window.addEventListener("scroll", updateScrollUI, { passive: true });
  updateScrollUI();

  /* -------------------------------------------------
   * Mobile Menu Drawer
   * ------------------------------------------------- */
  const menuToggle = $("#menuToggle");
  const navLinks = $("#navLinks");

  menuToggle?.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(open));
  });

  $$("a", navLinks).forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("open");
      menuToggle?.setAttribute("aria-expanded", "false");
    });
  });

  /* -------------------------------------------------
   * Ambient Cursor Glow (Desktop)
   * ------------------------------------------------- */
  const cursorGlow = $("#cursorGlow");
  if (cursorGlow && window.matchMedia("(pointer: fine)").matches) {
    window.addEventListener("pointermove", (e) => {
      cursorGlow.style.opacity = "1";
      cursorGlow.style.left = `${e.clientX}px`;
      cursorGlow.style.top = `${e.clientY}px`;
    });
  }

  /* -------------------------------------------------
   * Sequential Sliding Window Reveals (One by One)
   * ------------------------------------------------- */
  const slideWindows = $$(".slide-window");
  slideWindows.forEach((el) => {
    const delay = Number(el.dataset.delay ?? 0);
    el.style.setProperty("--stagger", String(delay));
  });

  const revealInViewport = () => {
    const vh = window.innerHeight || document.documentElement.clientHeight;
    slideWindows.forEach((el) => {
      if (el.classList.contains("is-visible")) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.96 && rect.bottom > 0) {
        el.classList.add("is-visible");
      }
    });
  };

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.05, rootMargin: "0px 0px -10px 0px" }
    );
    slideWindows.forEach((el) => observer.observe(el));
  } else {
    slideWindows.forEach((el) => el.classList.add("is-visible"));
  }

  window.addEventListener("scroll", revealInViewport, { passive: true });
  setTimeout(revealInViewport, 120);

  /* -------------------------------------------------
   * Smooth Anchor Navigation + Immediate Window Reveal
   * ------------------------------------------------- */
  const revealSection = (target) => {
    if (!target) return;
    target.querySelectorAll(".slide-window").forEach((el) => {
      el.classList.add("is-visible");
    });
  };

  $$('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", (e) => {
      const href = anchor.getAttribute("href");
      if (!href || href === "#") return;
      const target = document.querySelector(href);
      if (!target) return;
      e.preventDefault();
      revealSection(target);
      if (href === "#top") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      history.replaceState(null, "", href);
    });
  });

  // Scroll-spy active state for top nav links
  const navSectionLinks = $$('.nav-links a[href^="#"]');
  const sections = navSectionLinks
    .map((a) => document.querySelector(a.getAttribute("href")))
    .filter(Boolean);

  const updateActiveNav = () => {
    const scrollPos = window.scrollY + 140;
    let currentId = "";
    sections.forEach((sec) => {
      if (sec.offsetTop <= scrollPos) currentId = sec.id;
    });
    navSectionLinks.forEach((a) => {
      a.classList.toggle("active", a.getAttribute("href") === `#${currentId}`);
    });
  };
  window.addEventListener("scroll", updateActiveNav, { passive: true });
  updateActiveNav();

  /* -------------------------------------------------
   * Hero Stat Counters
   * ------------------------------------------------- */
  const counters = $$("[data-count]");
  counters.forEach((el) => {
    const target = Number(el.dataset.count);
    const suffix = el.dataset.suffix || "";
    const duration = 1200;
    const start = performance.now();

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = `${Math.round(target * eased)}${suffix}`;
      if (progress < 1) requestAnimationFrame(tick);
    };
    setTimeout(() => requestAnimationFrame(tick), 420);
  });

  /* -------------------------------------------------
   * Interactive Sliding Window Deck (Services)
   * ------------------------------------------------- */
  const deckTrack = $("#deckTrack");
  const deckTabs = $$(".deck-tab");
  const deckPrev = $("#deckPrev");
  const deckNext = $("#deckNext");
  const deckProgressBar = $("#deckProgressBar");
  const totalSlides = deckTabs.length;
  let currentSlide = 0;

  const goToSlide = (idx) => {
    currentSlide = (idx + totalSlides) % totalSlides;
    if (deckTrack) {
      deckTrack.style.transform = `translate3d(-${currentSlide * 100}%, 0, 0)`;
    }
    deckTabs.forEach((tab, i) => {
      const active = i === currentSlide;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    if (deckProgressBar) {
      deckProgressBar.style.width = `${((currentSlide + 1) / totalSlides) * 100}%`;
    }
  };

  deckTabs.forEach((tab) => {
    tab.addEventListener("click", () => goToSlide(Number(tab.dataset.slide)));
  });
  deckPrev?.addEventListener("click", () => goToSlide(currentSlide - 1));
  deckNext?.addEventListener("click", () => goToSlide(currentSlide + 1));

  // Touch swipe support on deck
  let touchStartX = 0;
  deckTrack?.addEventListener(
    "touchstart",
    (e) => {
      touchStartX = e.changedTouches[0].screenX;
    },
    { passive: true }
  );
  deckTrack?.addEventListener(
    "touchend",
    (e) => {
      const delta = e.changedTouches[0].screenX - touchStartX;
      if (Math.abs(delta) > 45) {
        goToSlide(delta < 0 ? currentSlide + 1 : currentSlide - 1);
      }
    },
    { passive: true }
  );

  // Subtle auto-advance until user interacts
  let deckAuto = setInterval(() => goToSlide(currentSlide + 1), 6500);
  const stopAuto = () => {
    clearInterval(deckAuto);
  };
  [deckPrev, deckNext, ...deckTabs].forEach((el) => el?.addEventListener("click", stopAuto));

  /* -------------------------------------------------
   * Work Filter Pills & Project Detail Modal
   * ------------------------------------------------- */
  const filterPills = $$(".filter-pill");
  const workCards = $$(".work-card");

  filterPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      const filter = pill.dataset.filter;
      filterPills.forEach((p) => p.classList.toggle("active", p === pill));
      workCards.forEach((card) => {
        const match = filter === "all" || card.dataset.category === filter;
        card.classList.toggle("is-hidden", !match);
        if (match) card.classList.add("is-visible");
      });
    });
  });

  const PROJECTS = {
    novapay: {
      tag: "FINTECH SAAS STORY",
      title: "NovaPay Treasury",
      desc: "Story: A small finance team wanted to stop looking like a boring spreadsheet bank. We imagined a sharp obsidian cockpit with glowing lime cues, interactive ROI cards, and a clean enquiry flow that feels effortless.",
      metrics: [
        { val: "Dark UI", label: "Visual Direction" },
        { val: "Sliding", label: "Motion Style" },
        { val: "Full-Stack", label: "Lead Capture" },
      ],
    },
    solskin: {
      tag: "DTC E-COMMERCE STORY",
      title: "Solskin Botanicals",
      desc: "Story: Skincare brands often drown visitors in popups. We stripped everything back to calm editorial typography, a buttery sliding cart drawer, and warm amber contrast that lets the products breathe.",
      metrics: [
        { val: "Editorial", label: "Visual Direction" },
        { val: "Cart Drawer", label: "Key Feature" },
        { val: "Mobile-1st", label: "Responsive" },
      ],
    },
    monolith: {
      tag: "ARCHITECTURE STORY",
      title: "Monolith Architects",
      desc: "Story: Architects hate cluttered websites. So we built a museum-like digital gallery where every project window slides open like turning pages in a heavyweight hardcover monograph.",
      metrics: [
        { val: "Minimal", label: "Visual Direction" },
        { val: "Gallery", label: "Layout Type" },
        { val: "WhatsApp", label: "Enquiry Flow" },
      ],
    },
    pulseai: {
      tag: "AI WORKSPACE STORY",
      title: "PulseOS Analytics",
      desc: "Story: How do you explain a futuristic product before launch day? With kinetic UI mockups that animate right inside the browser, crisp feature windows, and a one-minute waitlist enquiry form.",
      metrics: [
        { val: "Futuristic", label: "Visual Direction" },
        { val: "Waitlist", label: "Key Feature" },
        { val: "60fps", label: "Animations" },
      ],
    },
    kuro: {
      tag: "SPECIALTY COFFEE STORY",
      title: "Kuro Roastery",
      desc: "Story: Built around the ritual of a morning pour-over. Moody dark-roast palettes, quick flavour-note cards, and a streamlined subscription enquiry experience for coffee lovers.",
      metrics: [
        { val: "Warm Dark", label: "Visual Direction" },
        { val: "Storefront", label: "Layout Type" },
        { val: "Custom", label: "Checkout Flow" },
      ],
    },
    veloce: {
      tag: "EV MOBILITY STORY",
      title: "Veloce Mobility",
      desc: "Story: Electric city bikes deserve a website that actually feels fast. We paired bold neon accents with an interactive spec deck and a quick city-based test-ride booking form.",
      metrics: [
        { val: "Bold Neon", label: "Visual Direction" },
        { val: "Spec Deck", label: "Key Feature" },
        { val: "Enquiry", label: "Booking Flow" },
      ],
    },
  };

  const projectModal = $("#projectModal");
  const modalTag = $("#modalTag");
  const modalTitle = $("#modalTitle");
  const modalDesc = $("#modalDesc");
  const modalMetrics = $("#modalMetrics");
  const modalClose = $("#modalClose");
  const modalCta = $("#modalCta");

  const closeModal = (el) => {
    el?.classList.remove("open");
    el?.setAttribute("aria-hidden", "true");
  };

  workCards.forEach((card) => {
    card.addEventListener("click", () => {
      const data = PROJECTS[card.dataset.project];
      if (!data) return;
      modalTag.textContent = data.tag;
      modalTitle.textContent = data.title;
      modalDesc.textContent = data.desc;
      modalMetrics.innerHTML = data.metrics
        .map((m) => `<div class="mm-box"><strong>${m.val}</strong><span>${m.label}</span></div>`)
        .join("");
      projectModal.classList.add("open");
      projectModal.setAttribute("aria-hidden", "false");
    });
  });

  modalClose?.addEventListener("click", () => closeModal(projectModal));
  modalCta?.addEventListener("click", () => closeModal(projectModal));
  projectModal?.addEventListener("click", (e) => {
    if (e.target === projectModal) closeModal(projectModal);
  });

  /* -------------------------------------------------
   * Pre-select Service or Budget from CTA Buttons
   * ------------------------------------------------- */
  $$("[data-preselect]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = $("#service");
      if (sel) sel.value = btn.dataset.preselect;
    });
  });

  $$("[data-budget]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = $("#budget");
      if (sel) sel.value = btn.dataset.budget;
    });
  });

  /* -------------------------------------------------
   * FAQ Accordion
   * ------------------------------------------------- */
  $$(".faq-item").forEach((item) => {
    const q = $(".faq-q", item);
    const a = $(".faq-a", item);
    q?.addEventListener("click", () => {
      const isOpen = item.classList.toggle("open");
      q.setAttribute("aria-expanded", String(isOpen));
      a.style.maxHeight = isOpen ? `${a.scrollHeight}px` : "0px";
    });
  });

  /* -------------------------------------------------
   * Enquiry Form Submission
   * ------------------------------------------------- */
  const enquiryForm = $("#enquiryForm");
  const submitBtn = $("#submitBtn");
  const btnLabel = $(".btn-label", submitBtn || document);
  const formError = $("#formError");
  const successModal = $("#successModal");
  const successMsg = $("#successMsg");
  const receiptBox = $("#receiptBox");
  const successClose = $("#successClose");
  const successDone = $("#successDone");

  const escapeHtml = (str) =>
    String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  successClose?.addEventListener("click", () => closeModal(successModal));
  successDone?.addEventListener("click", () => closeModal(successModal));
  successModal?.addEventListener("click", (e) => {
    if (e.target === successModal) closeModal(successModal);
  });

  enquiryForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    formError.textContent = "";

    const payload = {
      name: $("#name").value.trim(),
      phone: $("#phone").value.trim(),
      email: $("#email").value.trim(),
      company: $("#company").value.trim(),
      service: $("#service").value,
      budget: $("#budget").value,
      timeline: $("#timeline").value,
      message: $("#message").value.trim(),
    };

    if (payload.name.length < 2) {
      formError.textContent = "Please enter your full name.";
      $("#name").focus();
      return;
    }
    if (payload.phone.replace(/\D/g, "").length < 7) {
      formError.textContent = "Please enter a valid phone number.";
      $("#phone").focus();
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payload.email)) {
      formError.textContent = "Please enter a valid email address.";
      $("#email").focus();
      return;
    }
    if (payload.message.length < 5) {
      formError.textContent = "Please share a quick note about your website project.";
      $("#message").focus();
      return;
    }

    submitBtn.classList.add("loading");
    btnLabel.textContent = "Sending Enquiry...";

    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        formError.textContent = data.error || "Could not submit your enquiry. Please try again.";
        return;
      }

      const rec = data.enquiry;
      successMsg.textContent = data.email_sent
        ? "Your enquiry has been saved and our team was notified instantly by email."
        : "Your enquiry is safely logged in our studio inbox. We’ll contact you within 24 hours.";

      receiptBox.innerHTML = `
        <div><span>Reference ID</span><strong>#${escapeHtml(rec.id)}</strong></div>
        <div><span>Name</span><strong>${escapeHtml(rec.name)}</strong></div>
        <div><span>WhatsApp</span><strong>${escapeHtml(rec.phone)}</strong></div>
        <div><span>Email</span><strong>${escapeHtml(rec.email)}</strong></div>
        <div><span>Service</span><strong>${escapeHtml(rec.service)}</strong></div>
        <div><span>Budget</span><strong>${escapeHtml(rec.budget)}</strong></div>
      `;

      enquiryForm.reset();
      successModal.classList.add("open");
      successModal.setAttribute("aria-hidden", "false");
    } catch (err) {
      formError.textContent =
        "Unable to reach the server. Make sure `python server.py` is running and reload this page.";
    } finally {
      submitBtn.classList.remove("loading");
      btnLabel.textContent = "Send Project Enquiry";
    }
  });
})();
