(function () {
  var config = window.SK_SUPABASE_CONFIG || {};
  var message = document.getElementById("loginMessage");
  var form = document.getElementById("loginForm");
  var button = document.getElementById("loginButton");
  var password = document.getElementById("password");
  var passwordToggle = document.getElementById("passwordToggle");

  function showMessage(text, type) {
    message.textContent = text;
    message.className = "form-message " + (type || "");
  }

  function configured() {
    return Boolean(config.url && config.publishableKey && window.supabase);
  }

  if (!configured()) {
    showMessage("The secure portal is not configured yet. Please contact SK Risk Management.", "error");
  } else {
    var client = window.supabase.createClient(config.url, config.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    client.auth.getSession().then(function (result) {
      if (result.data && result.data.session) window.location.replace("./portal.html");
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;

      var remember = document.getElementById("remember").checked;
      client = window.supabase.createClient(config.url, config.publishableKey, {
        auth: { persistSession: remember, autoRefreshToken: true, detectSessionInUrl: true }
      });

      button.disabled = true;
      button.textContent = "Signing in\u2026";
      showMessage("");
      var email = document.getElementById("email").value.trim();

      client.auth.signInWithPassword({ email: email, password: password.value }).then(function (result) {
        if (result.error) throw result.error;
        if (!result.data.session) throw new Error("Login succeeded but no secure session was created.");

        return client.from("profiles").select("role,active").eq("id", result.data.user.id).maybeSingle();
      }).then(function (profileResult) {
        if (profileResult && profileResult.error) throw profileResult.error;
        var profile = profileResult && profileResult.data;
        if (!profile || !profile.active) {
          client.auth.signOut();
          throw new Error("Your account is inactive or its profile is unavailable. Contact the administrator.");
        }
        window.location.replace("./portal.html");
      }).catch(function (error) {
        var text = "We could not sign you in. Check your email and password.";
        if (error && error.message && /inactive|profile is unavailable/i.test(error.message)) text = error.message;
        showMessage(text, "error");
        button.disabled = false;
        button.textContent = "Sign in securely";
      });
    });

    document.getElementById("forgotPassword").addEventListener("click", function () {
      var email = document.getElementById("email").value.trim();
      if (!email) {
        showMessage("Enter your official email first, then choose Forgot password.", "error");
        return;
      }
      if (window.location.protocol === "file:") {
        showMessage("Password reset requires the deployed HTTPS portal. This local file URL cannot be used as a Supabase reset redirect.", "error");
        return;
      }
      showMessage("Sending password reset instructions\u2026", "");
      client.auth.resetPasswordForEmail(email, { redirectTo: new URL("./portal-reset-password.html", window.location.href).href }).then(function (result) {
        if (result.error) throw result.error;
        showMessage("If this account exists, password reset instructions have been sent.", "success");
      }).catch(function (error) {
        var detail = error && error.message ? error.message : "Unknown Supabase authentication error.";
        showMessage("Password reset could not be started: " + detail, "error");
      });
    });

    passwordToggle.addEventListener("click", function () {
      var hidden = password.type === "password";
      password.type = hidden ? "text" : "password";
      passwordToggle.textContent = hidden ? "Hide" : "Show";
      passwordToggle.setAttribute("aria-label", hidden ? "Hide password" : "Show password");
    });
  }
})();
