(() => {
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;

  /* -------------------------------------------------
   * Navbar Scroll State, Progress Hairline & Hero Parallax
   * ------------------------------------------------- */
  const navbar = $("#navbar");
  const scrollProgress = $("#scrollProgress");
  const heroImg = $("#heroImg");
  const processRail = $("#processRail");

  const updateScrollUI = () => {
    const y = window.scrollY;
    navbar?.classList.toggle("scrolled", y > 16);
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const pct = maxScroll > 0 ? Math.min(100, (y / maxScroll) * 100) : 0;
    if (scrollProgress) scrollProgress.style.width = `${pct}%`;

    // Subtle scroll-linked parallax on the hero photograph
    if (heroImg && !prefersReducedMotion && y < window.innerHeight * 1.3) {
      const ty = Math.min(48, y * 0.08);
      heroImg.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) scale(1.03)`;
    }

    // Draw terracotta timeline rail across the 4 process chapters
    if (processRail && !processRail.classList.contains("is-drawn")) {
      const rect = processRail.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.88) {
        processRail.classList.add("is-drawn");
      }
    }
  };
  window.addEventListener("scroll", updateScrollUI, { passive: true });
  updateScrollUI();

  /* -------------------------------------------------
   * Mobile Menu Drawer (Esc + Outside Click)
   * ------------------------------------------------- */
  const menuToggle = $("#menuToggle");
  const navLinks = $("#navLinks");

  const closeMenu = () => {
    navLinks?.classList.remove("open");
    menuToggle?.setAttribute("aria-expanded", "false");
  };

  menuToggle?.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = navLinks.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(open));
  });

  $$("a", navLinks).forEach((link) => link.addEventListener("click", closeMenu));

  document.addEventListener("click", (e) => {
    if (!navLinks?.classList.contains("open")) return;
    if (!navLinks.contains(e.target) && !menuToggle?.contains(e.target)) closeMenu();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && navLinks?.classList.contains("open")) {
      closeMenu();
      menuToggle?.focus();
    }
  });

  /* -------------------------------------------------
   * Restrained Staggered Scroll Reveals
   * ------------------------------------------------- */
  const reveals = $$(".reveal");
  if ("IntersectionObserver" in window && !prefersReducedMotion) {
    const obs = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const delay = Number(entry.target.style.getPropertyValue("--stagger") || 0) * 90;
            setTimeout(() => entry.target.classList.add("is-visible"), delay);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06, rootMargin: "0px 0px -20px 0px" }
    );
    reveals.forEach((el) => obs.observe(el));
    setTimeout(() => {
      const vh = window.innerHeight || document.documentElement.clientHeight;
      reveals.forEach((el) => {
        if (el.getBoundingClientRect().top < vh) el.classList.add("is-visible");
      });
    }, 120);
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
    processRail?.classList.add("is-drawn");
  }

  /* -------------------------------------------------
   * Subtle BklitUI-Style Number Roll on Hero Metric
   * ------------------------------------------------- */
  if (!prefersReducedMotion) {
    $$("[data-roll]").forEach((el) => {
      const target = Number(el.dataset.roll);
      const suffix = el.dataset.suffix || "";
      const start = performance.now();
      const duration = 950;
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = `${Math.round(target * eased)}${suffix}`;
        if (t < 1) requestAnimationFrame(tick);
      };
      setTimeout(() => requestAnimationFrame(tick), 260);
    });
  }

  /* -------------------------------------------------
   * Tactile Magnetic Buttons (Motion.dev / Kokonut Feel)
   * ------------------------------------------------- */
  if (finePointer && !prefersReducedMotion) {
    $$(".btn-magnetic").forEach((btn) => {
      btn.addEventListener("pointermove", (e) => {
        const r = btn.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * 0.16;
        const y = (e.clientY - r.top - r.height / 2) * 0.22;
        btn.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      });
      btn.addEventListener("pointerleave", () => {
        btn.style.transform = "translate3d(0, 0, 0)";
      });
    });
  }

  /* -------------------------------------------------
   * Subtle 3D Micro-Tilt & Gallery Spotlight Sheen
   * ------------------------------------------------- */
  if (finePointer && !prefersReducedMotion) {
    $$(".tilt-card").forEach((card) => {
      const media = $(".work-media", card);
      if (!media) return;
      card.addEventListener("pointermove", (e) => {
        const r = media.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        const rx = (0.5 - py) * 3.8;
        const ry = (px - 0.5) * 3.8;
        media.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        media.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
        media.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      });
      card.addEventListener("pointerleave", () => {
        media.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg)";
      });
    });
  }

  /* -------------------------------------------------
   * Smooth Anchor Navigation & Scroll Spy
   * ------------------------------------------------- */
  const revealSection = (target) => {
    target?.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-visible"));
    if (target?.id === "process") processRail?.classList.add("is-drawn");
  };

  $$('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", (e) => {
      const href = anchor.getAttribute("href");
      if (!href || href === "#") return;
      const target = document.querySelector(href);
      if (!target) return;
      e.preventDefault();
      revealSection(target);
      const behavior = prefersReducedMotion ? "auto" : "smooth";
      if (href === "#top") window.scrollTo({ top: 0, behavior });
      else target.scrollIntoView({ behavior, block: "start" });
      history.replaceState(null, "", href);
    });
  });

  const navSectionLinks = $$('.nav-links a[href^="#"]:not(.btn)');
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
   * Native <dialog> Light-Dismiss Fallback (Safari)
   * ------------------------------------------------- */
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    $$('dialog[closedby="any"]').forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    });
  }

  /* -------------------------------------------------
   * Capabilities Interactive Ledger + Sliding Bar
   * ------------------------------------------------- */
  const capTabs = $$(".cap-tab");
  const capPanels = $$(".cap-panel");
  const capIndicator = $("#capIndicator");

  const moveCapIndicator = (tab) => {
    if (!capIndicator || !tab) return;
    capIndicator.style.height = `${tab.offsetHeight}px`;
    capIndicator.style.transform = `translate3d(0, ${tab.offsetTop}px, 0)`;
  };

  const selectCapability = (idx, focus = false) => {
    const nextIdx = (idx + capTabs.length) % capTabs.length;
    capTabs.forEach((tab, i) => {
      const active = i === nextIdx;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active) {
        moveCapIndicator(tab);
        if (focus) tab.focus();
      }
    });
    capPanels.forEach((panel, i) => {
      panel.hidden = i !== nextIdx;
    });
  };

  capTabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectCapability(i));
    tab.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        selectCapability(i + 1, true);
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        selectCapability(i - 1, true);
      } else if (e.key === "Home") {
        e.preventDefault();
        selectCapability(0, true);
      } else if (e.key === "End") {
        e.preventDefault();
        selectCapability(capTabs.length - 1, true);
      }
    });
  });

  /* -------------------------------------------------
   * Work Filter + Shared-Element Underline Indicator
   * ------------------------------------------------- */
  const filterPills = $$(".filter-pill");
  const filterIndicator = $("#filterIndicator");
  const workCards = $$(".work-card");

  const moveFilterIndicator = (pill) => {
    if (!filterIndicator || !pill) return;
    filterIndicator.style.width = `${pill.offsetWidth}px`;
    filterIndicator.style.transform = `translate3d(${pill.offsetLeft}px, 0, 0)`;
  };

  filterPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      const filter = pill.dataset.filter;
      filterPills.forEach((p) => {
        const active = p === pill;
        p.classList.toggle("active", active);
        p.setAttribute("aria-pressed", String(active));
      });
      moveFilterIndicator(pill);

      let shownIdx = 0;
      workCards.forEach((card) => {
        const match = filter === "all" || card.dataset.category === filter;
        card.classList.toggle("is-hidden", !match);
        card.classList.remove("is-filtering");
        if (match) {
          card.classList.add("is-visible");
          if (!prefersReducedMotion) {
            void card.offsetWidth;
            card.style.animationDelay = `${shownIdx * 55}ms`;
            card.classList.add("is-filtering");
          }
          shownIdx++;
        }
      });
    });
  });

  const syncIndicators = () => {
    moveFilterIndicator($(".filter-pill.active"));
    moveCapIndicator($('.cap-tab[aria-selected="true"]'));
  };
  window.addEventListener("resize", syncIndicators, { passive: true });
  requestAnimationFrame(syncIndicators);
  document.fonts?.ready?.then(syncIndicators);

  /* -------------------------------------------------
   * Case Study Native Dialog
   * ------------------------------------------------- */
  const PROJECTS = {
    novapay: {
      tag: "01 / Fintech Product",
      title: "NovaPay Treasury",
      service: "Custom Website Development",
      image: "assets/work-novapay.jpg",
      alt: "NovaPay Treasury concept on a matte-black laptop resting on travertine limestone",
      desc: "A finance team tired of looking like a cluttered spreadsheet app. We designed a calm editorial reporting surface grounded in travertine neutrality, crisp typographic hierarchy, and an effortless pricing calculator.",
      metrics: [
        { val: "Editorial", label: "Direction" },
        { val: "Calculator", label: "Key Feature" },
        { val: "Full-Stack", label: "Enquiry Flow" },
      ],
    },
    solskin: {
      tag: "02 / DTC Commerce",
      title: "Solskin Botanicals",
      service: "E-Commerce Store",
      image: "assets/work-solskin.jpg",
      alt: "Solskin Botanicals frosted amber serum bottle beside a travertine arch",
      desc: "Most skincare sites drown visitors in discount popups. We stripped everything back to warm botanical photography, calm product storytelling, and a frictionless mobile-first bag flow.",
      metrics: [
        { val: "Apothecary", label: "Direction" },
        { val: "Slide Bag", label: "Key Feature" },
        { val: "Mobile-1st", label: "Responsive" },
      ],
    },
    monolith: {
      tag: "03 / Architecture",
      title: "Monolith Architects",
      service: "Animated Portfolio / Showcase",
      image: "assets/work-monolith.jpg",
      alt: "Monolith Architects concrete and warm oak pavilion interior",
      desc: "Designed like a printed architectural monograph: generous whitespace, unhurried imagery, sharp hairline captions, and a direct WhatsApp consultation path for prospective clients.",
      metrics: [
        { val: "Spatial", label: "Direction" },
        { val: "Gallery", label: "Format" },
        { val: "WhatsApp", label: "Lead Flow" },
      ],
    },
    pulseai: {
      tag: "04 / Software Launch",
      title: "PulseOS Analytics",
      service: "Custom Website Development",
      image: "assets/work-pulseos.jpg",
      alt: "PulseOS Analytics interface on a brushed aluminum studio monitor",
      desc: "Instead of neon sci-fi tropes, we framed an analytics launch with industrial Dieter Rams restraint: monochrome charts, direct product copy, and a fast structured waitlist intake.",
      metrics: [
        { val: "Industrial", label: "Direction" },
        { val: "Waitlist", label: "Key Feature" },
        { val: "Sub-Second", label: "Performance" },
      ],
    },
    kuro: {
      tag: "05 / Specialty Coffee",
      title: "Kuro Roastery",
      service: "E-Commerce Store",
      image: "assets/work-kuro.jpg",
      alt: "Kuro Roastery pour-over coffee ceremony with matte black kettle",
      desc: "Built around the quiet ritual of a morning pour-over. Tactile photography, clean roast tasting notes, and a streamlined subscription enquiry experience for regulars.",
      metrics: [
        { val: "Tactile", label: "Direction" },
        { val: "Subscription", label: "Format" },
        { val: "Razorpay", label: "Checkout Ready" },
      ],
    },
    veloce: {
      tag: "06 / Electric Mobility",
      title: "Veloce Mobility",
      service: "Brand & UI Design",
      image: "assets/work-veloce.jpg",
      alt: "Veloce matte charcoal electric bicycle against a sunlit plaster wall",
      desc: "Hardware deserves photography with air around it. We paired architectural daylight shots with a concise spec breakdown and a one-screen city test-ride booking form.",
      metrics: [
        { val: "Architectural", label: "Direction" },
        { val: "Spec Sheet", label: "Key Feature" },
        { val: "Booking", label: "Conversion" },
      ],
    },
  };

  const projectModal = $("#projectModal");
  const modalPhoto = $("#modalPhoto");
  const modalTag = $("#modalTag");
  const modalTitle = $("#modalTitle");
  const modalDesc = $("#modalDesc");
  const modalMetrics = $("#modalMetrics");
  const modalClose = $("#modalClose");
  const modalCta = $("#modalCta");
  let activeProject = null;

  workCards.forEach((card) => {
    card.addEventListener("click", () => {
      const data = PROJECTS[card.dataset.project];
      if (!data || !projectModal) return;
      activeProject = data;
      modalPhoto.src = data.image;
      modalPhoto.alt = data.alt;
      modalTag.textContent = data.tag;
      modalTitle.textContent = data.title;
      modalDesc.textContent = data.desc;

      modalMetrics.textContent = "";
      data.metrics.forEach((m) => {
        const box = document.createElement("div");
        box.className = "mm-box";
        const strong = document.createElement("strong");
        strong.textContent = m.val;
        const span = document.createElement("span");
        span.textContent = m.label;
        box.append(strong, span);
        modalMetrics.append(box);
      });

      projectModal.showModal();
    });
  });

  modalClose?.addEventListener("click", () => projectModal?.close());
  modalCta?.addEventListener("click", () => {
    if (activeProject) {
      const serviceSel = $("#service");
      const messageEl = $("#message");
      if (serviceSel && activeProject.service) serviceSel.value = activeProject.service;
      if (messageEl && !messageEl.value.trim()) {
        messageEl.value = `Hi Kinetix — I'd love something inspired by the "${activeProject.title}" direction. `;
        updateCharCount();
      }
    }
    projectModal?.close();
  });

  /* -------------------------------------------------
   * Sliding Currency Switcher (USD / INR) + Blur Roll
   * ------------------------------------------------- */
  const BUDGET_OPTIONS = {
    USD: {
      launchpad: { value: "$499 - Launchpad", label: "$499 — Launchpad" },
      growth: { value: "$1,199 - Growth Studio", label: "$1,199 — Growth Studio" },
      custom: { value: "$2,400+ - Custom / E-Com", label: "$2,400+ — Custom / E-Com" },
      unsure: { value: "Not sure yet", label: "Not sure yet" },
    },
    INR: {
      launchpad: { value: "₹41,000 - Launchpad", label: "₹41,000 — Launchpad" },
      growth: { value: "₹99,000 - Growth Studio", label: "₹99,000 — Growth Studio" },
      custom: { value: "₹1,99,000+ - Custom / E-Com", label: "₹1,99,000+ — Custom / E-Com" },
      unsure: { value: "Not sure yet", label: "Not sure yet" },
    },
  };

  const currencyToggle = $("#currencyToggle");
  const currencyButtons = $$(".currency-btn");
  const priceAmounts = $$(".price-amount");
  const budgetSelect = $("#budget");
  const budgetCtas = $$("[data-budget-key]");

  const applyCurrency = (currency) => {
    const map = BUDGET_OPTIONS[currency] || BUDGET_OPTIONS.USD;
    currencyToggle?.setAttribute("data-currency", currency);
    currencyButtons.forEach((btn) => {
      const active = btn.dataset.currency === currency;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    priceAmounts.forEach((el, i) => {
      const next = currency === "INR" ? el.dataset.inr : el.dataset.usd;
      if (el.textContent === next) return;
      if (prefersReducedMotion) {
        el.textContent = next;
        return;
      }
      setTimeout(() => {
        el.classList.add("is-rolling");
        setTimeout(() => {
          el.textContent = next;
          el.classList.remove("is-rolling");
        }, 170);
      }, i * 50);
    });

    budgetCtas.forEach((btn) => {
      const entry = map[btn.dataset.budgetKey];
      if (entry) btn.dataset.budget = entry.value;
    });
    if (budgetSelect) {
      Array.from(budgetSelect.options).forEach((opt) => {
        const entry = map[opt.dataset.key];
        if (!entry) return;
        opt.value = entry.value;
        opt.textContent = entry.label;
      });
    }
  };

  currencyButtons.forEach((btn) => {
    btn.addEventListener("click", () => applyCurrency(btn.dataset.currency));
  });

  $$("[data-preselect]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = $("#service");
      if (sel) sel.value = btn.dataset.preselect;
    });
  });

  $$("[data-budget]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = $("#budget");
      if (sel && btn.dataset.budget) sel.value = btn.dataset.budget;
    });
  });

  /* -------------------------------------------------
   * Enquiry Form & Live Character Counter
   * ------------------------------------------------- */
  const enquiryForm = $("#enquiryForm");
  const messageInput = $("#message");
  const messageCount = $("#messageCount");
  const submitBtn = $("#submitBtn");
  const btnLabel = $(".btn-label", submitBtn || document);
  const formError = $("#formError");
  const successModal = $("#successModal");
  const successMsg = $("#successMsg");
  const receiptBox = $("#receiptBox");
  const successClose = $("#successClose");
  const successDone = $("#successDone");

  const updateCharCount = () => {
    if (!messageInput || !messageCount) return;
    const len = messageInput.value.length;
    messageCount.textContent = `${len} / 3000`;
    messageCount.classList.toggle("near-limit", len > 2700);
  };
  messageInput?.addEventListener("input", updateCharCount);
  updateCharCount();

  successClose?.addEventListener("click", () => successModal?.close());
  successDone?.addEventListener("click", () => successModal?.close());

  const appendReceiptRow = (label, value) => {
    const row = document.createElement("div");
    const span = document.createElement("span");
    span.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = String(value || "");
    row.append(span, strong);
    receiptBox.append(row);
  };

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

    const digits = payload.phone.replace(/\D/g, "");
    if (payload.name.length < 2) {
      formError.textContent = "Please enter your full name.";
      $("#name").focus();
      return;
    }
    if (digits.length < 7 || digits.length > 20) {
      formError.textContent = "Please enter a valid WhatsApp / phone number.";
      $("#phone").focus();
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payload.email)) {
      formError.textContent = "Please enter a valid email address.";
      $("#email").focus();
      return;
    }
    if (payload.message.length < 5) {
      formError.textContent = "Please share a quick note about your project.";
      $("#message").focus();
      return;
    }

    submitBtn.classList.add("loading");
    submitBtn.disabled = true;
    btnLabel.textContent = "Sending brief...";

    try {
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        formError.textContent =
          data.error || `Could not submit your enquiry (HTTP ${res.status}). Please try again.`;
        return;
      }

      const rec = data.enquiry;
      successMsg.textContent = data.email_sent
        ? "Your brief has been saved and our team was notified instantly by email."
        : "Your brief is safely logged in our studio inbox. We’ll respond within 24 hours.";

      receiptBox.textContent = "";
      appendReceiptRow("Reference", `#${rec.id}`);
      appendReceiptRow("Name", rec.name);
      appendReceiptRow("WhatsApp", rec.phone);
      appendReceiptRow("Email", rec.email);
      appendReceiptRow("Service", rec.service);
      appendReceiptRow("Budget", rec.budget);

      enquiryForm.reset();
      updateCharCount();
      successModal?.showModal();
    } catch {
      formError.textContent =
        "Unable to reach the server. Please verify the backend is running and try again.";
    } finally {
      submitBtn.classList.remove("loading");
      submitBtn.disabled = false;
      btnLabel.textContent = "Send project brief";
    }
  });
})();
