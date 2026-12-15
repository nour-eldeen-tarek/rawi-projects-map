/* =========================================================
   خريطة المشاريع — منطق الصفحة
   البيانات نفسها في index.html جوه مصفوفة PROJECTS.
   ========================================================= */
(function () {
  "use strict";

  // لون كل نوع مشروع (نفس اللون في الفلتر والنقط والبوب أب)
  var TYPE_COLORS = {
    "سكني": "#2563eb",
    "فيلا": "#16a34a",
    "تجاري": "#ea580c",
    "إداري": "#7c3aed"
  };
  var DEFAULT_COLOR = "#2563eb";

  var data = (typeof PROJECTS !== "undefined" ? PROJECTS : []).slice();

  function colorOf(project) {
    return TYPE_COLORS[project.type] || DEFAULT_COLOR;
  }

  function formatPrice(value) {
    return Number(value).toLocaleString("en-US");
  }

  // ---------- الخريطة ----------
  var map = L.map("map", {
    zoomControl: true,
    scrollWheelZoom: true,
    minZoom: 8
  }).setView([30.02, 31.24], 11);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);

  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);

  // ---------- تجميع النقط القريبة في كلاستر ----------
  var clusterGroup = L.markerClusterGroup({
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: true,
    maxClusterRadius: 48,
    disableClusteringAtZoom: 15,
    iconCreateFunction: function (cluster) {
      var n = cluster.getChildCount();
      var size = n < 10 ? "sm" : (n < 50 ? "md" : "lg");
      var px = size === "sm" ? 34 : (size === "md" ? 42 : 50);
      return L.divIcon({
        html: '<div class="pm-cluster pm-cluster--' + size + '">' + n + "</div>",
        className: "pm-cluster-icon",
        iconSize: L.point(px, px)
      });
    }
  });
  map.addLayer(clusterGroup);

  // ---------- محتوى البوب أب ----------
  function popupHtml(project) {
    return '' +
      '<article class="pm-card" style="--pm-color:' + colorOf(project) + '">' +
        '<img class="pm-card-img" src="' + project.image + '" alt="صورة مشروع ' + project.name + '" ' +
             'onerror="this.classList.add(\'pm-img-fail\')">' +
        '<div class="pm-card-body">' +
          '<span class="pm-card-type">' + project.type + '</span>' +
          '<h3 class="pm-card-name">' + project.name + '</h3>' +
          '<p class="pm-card-area">' + project.area + '</p>' +
          '<p class="pm-card-price"><span>يبدأ من</span> <strong>' + formatPrice(project.price) + '</strong> ج.م</p>' +
          '<p class="pm-card-desc">' + project.desc + '</p>' +
        '</div>' +
      '</article>';
  }

  // ---------- النقط ----------
  var markers = {};   // id -> { project, marker, element }
  var activeId = null;

  data.forEach(function (project) {
    var icon = L.divIcon({
      className: "pm-icon",
      html: '<span class="pm-marker" style="--dot:' + colorOf(project) + '"></span>',
      iconSize: [22, 22],
      iconAnchor: [11, 11],
      popupAnchor: [0, -14]
    });

    var marker = L.marker([project.lat, project.lng], {
      icon: icon,
      title: project.name + " — " + project.type,
      alt: project.name,
      keyboard: true,
      riseOnHover: true
    });

    marker.bindPopup(popupHtml(project), {
      className: "pm-popup",
      minWidth: 240,
      maxWidth: 280,
      autoPanPadding: [24, 64]
    });

    marker.on("click", function () { setActive(project.id); });
    marker.on("popupclose", function () {
      if (activeId === project.id) setActive(null);
    });

    clusterGroup.addLayer(marker);
    markers[project.id] = { project: project, marker: marker };
  });

  function setActive(id) {
    if (activeId && markers[activeId]) {
      var prev = markers[activeId].marker.getElement();
      if (prev) {
        var prevDot = prev.querySelector(".pm-marker");
        if (prevDot) prevDot.classList.remove("is-active");
      }
    }
    activeId = id;
    if (activeId && markers[activeId]) {
      var el = markers[activeId].marker.getElement();
      if (el) {
        var dot = el.querySelector(".pm-marker");
        if (dot) dot.classList.add("is-active");
      }
    }
  }

  // ---------- الفلتر ----------
  var types = [];
  data.forEach(function (project) {
    if (types.indexOf(project.type) === -1) types.push(project.type);
  });

  var chipsBox = document.getElementById("chips");
  var countEl = document.getElementById("count");
  var currentType = "الكل";

  function buildChips() {
    var all = document.createElement("button");
    all.type = "button";
    all.className = "chip";
    all.dataset.type = "الكل";
    all.setAttribute("aria-pressed", "true");
    all.innerHTML = "الكل";
    chipsBox.appendChild(all);

    types.forEach(function (type) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.dataset.type = type;
      chip.setAttribute("aria-pressed", "false");
      chip.innerHTML = '<span class="dot" style="--dot:' + (TYPE_COLORS[type] || DEFAULT_COLOR) + '"></span>' + type;
      chipsBox.appendChild(chip);
    });

    chipsBox.addEventListener("click", function (event) {
      var chip = event.target.closest(".chip");
      if (!chip) return;
      applyFilter(chip.dataset.type);
    });
  }

  function applyFilter(type) {
    currentType = type;
    Array.prototype.forEach.call(chipsBox.querySelectorAll(".chip"), function (chip) {
      chip.setAttribute("aria-pressed", String(chip.dataset.type === type));
    });

    // الفلتر بيشيل الماركر من الخريطة فعلاً (مش شفافية) ويرجّعه لما يختاره
    var visible = [];
    var toAdd = [];
    var toRemove = [];

    data.forEach(function (project) {
      var entry = markers[project.id];
      var show = (type === "الكل" || project.type === type);
      if (show) {
        visible.push(entry.marker);
        if (!clusterGroup.hasLayer(entry.marker)) toAdd.push(entry.marker);
      } else if (clusterGroup.hasLayer(entry.marker)) {
        toRemove.push(entry.marker);
      }
    });

    if (toRemove.length) clusterGroup.removeLayers(toRemove);
    if (toAdd.length) clusterGroup.addLayers(toAdd);

    countEl.textContent = visible.length + " من " + data.length + " مشاريع";
    map.closePopup();

    if (visible.length === 1) {
      map.setView(visible[0].getLatLng(), 14);
    } else if (visible.length > 1) {
      // بنحسب الزووم اللي يشيل كل النقط، وبعدين نحطه بنفسنا
      // (fitBounds لوحده بيختار زووم صغير أوي على الشاشات الضيقة)
      var bounds = L.featureGroup(visible).getBounds();
      var zoom = map.getBoundsZoom(bounds, false, L.point(36, 36));
      zoom = Math.max(Math.min(zoom, 13), 9);
      map.setView(bounds.getCenter(), zoom);
    }
  }

  document.getElementById("reset").addEventListener("click", function () {
    applyFilter("الكل");
  });

  // ---------- رابط مباشر لمشروع: index.html?project=lake-view ----------
  function openFromUrl() {
    var params = new URLSearchParams(window.location.search);
    var id = params.get("project") || window.location.hash.replace("#", "");
    if (!id || !markers[id]) return;
    var entry = markers[id];
    if (!clusterGroup.hasLayer(entry.marker)) clusterGroup.addLayer(entry.marker);
    clusterGroup.zoomToShowLayer(entry.marker, function () {
      entry.marker.openPopup();
      setActive(id);
    });
  }

  buildChips();
  applyFilter("الكل");
  openFromUrl();
})();
