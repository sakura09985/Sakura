const ANIME_CHARACTERS = [
  // 6 Male
  { id: "m1", name: "Levi", sex: "M", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=LeviAckerman" },
  { id: "m2", name: "Gojo", sex: "M", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=GojoSatoru" },
  { id: "m3", name: "Naruto", sex: "M", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=NarutoUzumaki" },
  { id: "m4", name: "Zoro", sex: "M", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=RoronoaZoro" },
  { id: "m5", name: "Senku", sex: "M", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=SenkuIshigami" },
  { id: "m6", name: "Tanjiro", sex: "M", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=TanjiroKamado" },
  // 6 Female
  { id: "f1", name: "Mikasa", sex: "F", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=MikasaAckerman" },
  { id: "f2", name: "Nobara", sex: "F", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=NobaraKugisaki" },
  { id: "f3", name: "Hinata", sex: "F", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=HinataHyuga" },
  { id: "f4", name: "Nami", sex: "F", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=NamiOnePiece" },
  { id: "f5", name: "Makima", sex: "F", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=MakimaChainsaw" },
  { id: "f6", name: "Nezuko", sex: "F", url: "https://api.dicebear.com/9.x/adventurer/svg?seed=NezukoKamado" }
];

const RANDOM_DP_POOL = [
  ...ANIME_CHARACTERS.map((c) => ({ label: `${c.name} (Anime)`, src: c.url })),
  { label: "Random Avatar 1", src: "https://api.dicebear.com/9.x/bottts/svg?seed=SakuraOne" },
  { label: "Random Avatar 2", src: "https://api.dicebear.com/9.x/bottts/svg?seed=SakuraTwo" }
];

const CATEGORIES = [
  { name: "Ladies Wear", icon: "👗", items: ["Kurti", "Suit Set", "Saree", "Lehenga", "Dupatta"] },
  { name: "Mens Wear", icon: "👔", items: ["Shirt", "Trousers", "Blazer", "Kurta Pajama", "Jacket"] },
  { name: "Kids Wear", icon: "🧸", items: ["Frock", "T-Shirt", "Shorts", "Hoodie"] },
  { name: "Footwear", icon: "👟", items: ["Sneakers", "Leather Shoes", "Loafers", "Sandals"] },
  { name: "Home & Bedding", icon: "🛏️", items: ["Bedsheet", "Blanket", "Curtain", "Pillow Cover"] }
];

let activeCategory = CATEGORIES[0].name;
let loginDpChoice = { mode: "random", label: "Random", src: "" };

let customer = {
  title: "Mr.",
  name: "Guest Customer",
  phone: "+91 98000 00000",
  address: "Virat Nagar Phase 2, Panipat",
  dpLabel: "Gojo (Anime)",
  dpSrc: ANIME_CHARACTERS[1].url
};

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickRandomAnime() {
  const item = pickRandom(ANIME_CHARACTERS);
  return { label: `${item.name} (Anime)`, src: item.url };
}

// Navigation tabs
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".page-section").forEach((s) => s.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.target).classList.add("active");
  });
});

// Home page: Browse categories + auto-scroll + search (no filter chips)
function renderCategories() {
  const grid = document.getElementById("categoryGrid");
  grid.innerHTML = "";
  CATEGORIES.forEach((cat) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "cat-card" + (cat.name === activeCategory ? " active" : "");
    card.innerHTML = `<span class="cat-icon">${cat.icon}</span><span>${cat.name}</span>`;
    card.addEventListener("click", () => {
      activeCategory = cat.name;
      renderCategories();
      renderGarments();
      document.getElementById("categoryResults").scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    grid.appendChild(card);
  });
}

function renderGarments() {
  const query = document.getElementById("garmentSearchInput").value.trim().toLowerCase();
  const catObj = CATEGORIES.find((c) => c.name === activeCategory);
  const filtered = (catObj ? catObj.items : []).filter((item) => item.toLowerCase().includes(query));
  const listEl = document.getElementById("garmentList");

  listEl.innerHTML = filtered.length
    ? filtered.map((item) => `<div class="item-row"><span>${item}</span><small>${activeCategory}</small></div>`).join("")
    : `<div class="item-row"><span>No matching garment found</span></div>`;
}

document.getElementById("garmentSearchInput").addEventListener("input", renderGarments);

// WhatsApp-style fullscreen DP lightbox
function openLightbox(src, title, caption) {
  document.getElementById("lightboxImage").src = src;
  document.getElementById("lightboxTitle").textContent = title || "DP";
  document.getElementById("lightboxCaption").textContent = caption || "";
  document.getElementById("dpLightbox").classList.add("open");
}

document.getElementById("closeLightboxBtn").addEventListener("click", () => {
  document.getElementById("dpLightbox").classList.remove("open");
});

document.getElementById("dpLightbox").addEventListener("click", (e) => {
  if (e.target.id === "dpLightbox") {
    document.getElementById("dpLightbox").classList.remove("open");
  }
});

// Sync Account & Staff views
function syncViews() {
  const fullName = `${customer.title} ${customer.name}`;

  document.getElementById("accountFullName").textContent = fullName;
  document.getElementById("accountPhone").textContent = customer.phone;
  document.getElementById("accountAddress").textContent = customer.address;

  const accImg = document.getElementById("accountDpImg");
  accImg.src = customer.dpSrc;
  accImg.onclick = () => openLightbox(customer.dpSrc, fullName, customer.dpLabel);

  document.getElementById("staffCustomerName").textContent = fullName;
  document.getElementById("staffCustomerPhone").textContent = customer.phone;
  document.getElementById("staffCustomerAddress").textContent = customer.address;

  const staffImg = document.getElementById("staffDpImg");
  staffImg.src = customer.dpSrc;
  staffImg.onclick = () => openLightbox(customer.dpSrc, `Customer: ${fullName}`, `Staff / Rider View • ${customer.dpLabel}`);
}

function renderAnimeGrid(targetId, onPick) {
  const container = document.getElementById(targetId);
  container.innerHTML = "";
  ANIME_CHARACTERS.forEach((char) => {
    const el = document.createElement("div");
    el.className = "anime-item";
    el.innerHTML = `<img src="${char.url}" alt="${char.name}" /><span>${char.name} (${char.sex})</span>`;
    el.addEventListener("click", () => {
      container.querySelectorAll(".anime-item").forEach((node) => node.classList.remove("selected"));
      el.classList.add("selected");
      onPick(char);
    });
    container.appendChild(el);
  });
}

function bindImageInput(inputEl, onDataUrl) {
  inputEl.addEventListener("change", () => {
    const file = inputEl.files && inputEl.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onDataUrl(reader.result, file.name);
    reader.readAsDataURL(file);
  });
}

// Login DP controls
document.getElementById("loginRandomBtn").addEventListener("click", () => {
  loginDpChoice = { mode: "random", label: "Random", src: "" };
  document.getElementById("loginDpBadge").textContent = "Random";
  document.querySelectorAll("#loginAnimeGrid .anime-item").forEach((el) => el.classList.remove("selected"));
});

document.getElementById("loginGalleryBtn").addEventListener("click", () => {
  document.getElementById("loginGalleryFile").click();
});

document.getElementById("loginCameraBtn").addEventListener("click", () => {
  document.getElementById("loginCameraFile").click();
});

bindImageInput(document.getElementById("loginGalleryFile"), (dataUrl, fileName) => {
  loginDpChoice = { mode: "custom", label: fileName, src: dataUrl };
  document.getElementById("loginDpBadge").textContent = "Gallery";
});

bindImageInput(document.getElementById("loginCameraFile"), (dataUrl) => {
  loginDpChoice = { mode: "custom", label: "Live Photo", src: dataUrl };
  document.getElementById("loginDpBadge").textContent = "Live Photo";
});

renderAnimeGrid("loginAnimeGrid", (char) => {
  loginDpChoice = { mode: "anime", label: `${char.name} (Anime)`, src: char.url };
  document.getElementById("loginDpBadge").textContent = char.name;
});

document.getElementById("loginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  let chosen = loginDpChoice;
  if (loginDpChoice.mode === "random" || !loginDpChoice.src) {
    const rand = pickRandom(RANDOM_DP_POOL);
    chosen = { mode: "random", label: rand.label, src: rand.src };
  }

  customer.title = document.getElementById("loginTitle").value;
  customer.name = document.getElementById("loginName").value.trim() || "Customer";
  customer.phone = document.getElementById("loginPhone").value.trim();
  customer.dpLabel = chosen.label;
  customer.dpSrc = chosen.src;

  syncViews();
  document.querySelector('[data-target="accountSection"]').click();
});

// Account DP button & Edit Profile button
document.getElementById("dpPickerToggleBtn").addEventListener("click", () => {
  const panel = document.getElementById("dpPickerPanel");
  const isHidden = panel.style.display === "none";
  panel.style.display = isHidden ? "block" : "none";
  if (isHidden) {
    openLightbox(customer.dpSrc, "Edit DP", `${customer.title} ${customer.name} • ${customer.dpLabel}`);
  }
});

document.getElementById("editProfileBtn").addEventListener("click", () => {
  const box = document.getElementById("editProfileBox");
  const isHidden = box.style.display === "none";
  box.style.display = isHidden ? "block" : "none";
  if (isHidden) {
    document.getElementById("editTitleInput").value = customer.title;
    document.getElementById("editNameInput").value = customer.name;
    document.getElementById("editPhoneInput").value = customer.phone;
    document.getElementById("editAddressInput").value = customer.address;
  }
});

document.getElementById("saveProfileBtn").addEventListener("click", () => {
  customer.title = document.getElementById("editTitleInput").value;
  customer.name = document.getElementById("editNameInput").value.trim() || customer.name;
  customer.phone = document.getElementById("editPhoneInput").value.trim() || customer.phone;
  customer.address = document.getElementById("editAddressInput").value.trim() || customer.address;
  syncViews();
  document.getElementById("editProfileBox").style.display = "none";
});

document.getElementById("accOpenLargeBtn").addEventListener("click", () => {
  openLightbox(customer.dpSrc, `${customer.title} ${customer.name}`, customer.dpLabel);
});

document.getElementById("accRandomAnimeBtn").addEventListener("click", () => {
  const randAnime = pickRandomAnime();
  customer.dpLabel = randAnime.label;
  customer.dpSrc = randAnime.src;
  syncViews();
  openLightbox(customer.dpSrc, "Random Anime DP", customer.dpLabel);
});

document.getElementById("accGalleryBtn").addEventListener("click", () => {
  document.getElementById("accGalleryFile").click();
});

document.getElementById("accLiveBtn").addEventListener("click", () => {
  document.getElementById("accCameraFile").click();
});

bindImageInput(document.getElementById("accGalleryFile"), (dataUrl, fileName) => {
  customer.dpLabel = fileName;
  customer.dpSrc = dataUrl;
  syncViews();
  openLightbox(customer.dpSrc, "Updated DP", customer.dpLabel);
});

bindImageInput(document.getElementById("accCameraFile"), (dataUrl) => {
  customer.dpLabel = "Live Photo";
  customer.dpSrc = dataUrl;
  syncViews();
  openLightbox(customer.dpSrc, "Live Photo DP", customer.dpLabel);
});

renderAnimeGrid("accountAnimeGrid", (char) => {
  customer.dpLabel = `${char.name} (Anime)`;
  customer.dpSrc = char.url;
  syncViews();
  openLightbox(customer.dpSrc, `${char.name} DP`, customer.dpLabel);
});

renderCategories();
renderGarments();
syncViews();
