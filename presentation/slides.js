(function () {
  if (document.documentElement.classList.contains("export")) return;

  var slides = Array.prototype.slice.call(document.querySelectorAll(".slide"));
  var indexEl = document.getElementById("index");
  var bar = document.getElementById("progress");
  var prev = document.getElementById("prev");
  var next = document.getElementById("next");
  var stage = document.getElementById("stage");
  var frame = document.getElementById("frame");
  var current = 0;

  function fromHash() {
    var n = parseInt(String(location.hash).replace("#", ""), 10);
    if (!n || n < 1 || n > slides.length) return 0;
    return n - 1;
  }

  function render() {
    slides.forEach(function (slide, i) {
      var on = i === current;
      slide.classList.toggle("is-active", on);
      slide.setAttribute("aria-hidden", on ? "false" : "true");
    });
    indexEl.textContent = (current + 1) + " / " + slides.length;
    bar.style.width = ((current + 1) / slides.length * 100) + "%";
    prev.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    var hash = "#" + (current + 1);
    if (location.hash !== hash) history.replaceState(null, "", hash);
  }

  function go(n) {
    current = Math.max(0, Math.min(slides.length - 1, n));
    render();
  }

  function fit() {
    var scale = Math.min((window.innerWidth - 32) / 1280, (window.innerHeight - 88) / 720);
    scale = Math.max(scale, 0.2);
    frame.style.width = (1280 * scale) + "px";
    frame.style.height = (720 * scale) + "px";
    stage.style.transform = "scale(" + scale + ")";
  }

  prev.addEventListener("click", function () { go(current - 1); });
  next.addEventListener("click", function () { go(current + 1); });

  document.addEventListener("keydown", function (event) {
    var key = event.key;
    if (key === "ArrowRight" || key === "ArrowDown" || key === "PageDown" || key === " ") {
      event.preventDefault();
      go(current + 1);
    } else if (key === "ArrowLeft" || key === "ArrowUp" || key === "PageUp") {
      event.preventDefault();
      go(current - 1);
    } else if (key === "Home") {
      event.preventDefault();
      go(0);
    } else if (key === "End") {
      event.preventDefault();
      go(slides.length - 1);
    }
  });

  window.addEventListener("resize", fit);
  window.addEventListener("hashchange", function () { go(fromHash()); });

  current = fromHash();
  fit();
  render();
})();
