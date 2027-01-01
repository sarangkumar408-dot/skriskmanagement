(function () {
  var config = window.SK_SUPABASE_CONFIG || {};
  var shell = document.getElementById("portalShell");
  var client = null;
  var session = null;
  var profile = null;
  var organisation = null;
  var cases = [];
  var organisationCount = 0;
  var activeOrganisationCount = 0;
  var activeCaseAction = "Submitted";
  var festivalRecords = [];
  var festivalPaused = false;
  var editingFestival = null;

  var clientNav = [
    ["dashboard","Dashboard"],["newCase","Initiate New Case"],["cases","All Cases"],
    ["completed","Completed Cases"],["reports","Reports"],["notifications","Notifications"],
    ["profile","My Profile"],["password","Change Password"],["logout","Logout"]
  ]

  function showNotice(text, type) {
    var notice = document.getElementById("portalNotice");
    notice.textContent = text;
    notice.className = "notice visible " + (type || "");
  }

  function statusClass(status) {
    var value = String(status || "").toLowerCase();
    if (value === "completed") return "completed";
    if (value === "on hold") return "on-hold";
    if (value === "rejected") return "rejected";
    return "";
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[char];
    });
  }

  function formatDate(value) {
    if (!value) return "-";
    var date = new Date(value);
    return isNaN(date.getTime()) ? "-" : date.toLocaleString("en-IN", { dateStyle:"medium", timeStyle:"short" });
  }

  function showView(viewName) {
    document.queryAll = document.queryAll || document.querySelectorAll;
    document.querySelectorAll(".view").forEach(function (view) { view.classList.remove("active"); });
    var view = document.getElementById(viewName === "newCase" ? "newCaseView" :
      viewName === "cases" || viewName === "completed" ? "casesView" :
      viewName === "reports" ? "reportsView" :
      viewName === "festivalThemes" ? "festivalThemesView" : "dashboardView");
    if (view) view.classList.add("active");
    document.getElementById("pageTitle").textContent = viewName === "newCase" ? "Initiate New Case" :
      viewName === "cases" ? "All Cases" : viewName === "festivalThemes" ? "Festival Themes" : "Dashboard";
    document.querySelectorAll(".portal-nav button").forEach(function (button) { button.classList.remove("active"); });
    var active = document.querySelector('[data-view="' + viewName + '"]');
    if (active) active.classList.add("active");
    document.getElementById("portalSidebar").classList.remove("open");
    document.getElementById("menuButton").setAttribute("aria-expanded", "false");
    if (viewName === "completed") {
      document.getElementById("caseFilterStatus").value = "Completed";
      filterCases();
    }
  }

  function renderNav() {
    var role = profile.role;
    var items = role === "super_admin" ?
      [["dashboard","Dashboard"],["organisations","Client Organisations"],["users","Client User Management"],["cases","Case Management"],["investigators","Investigators"],["reports","Verification Reports"],["billing","Billing"],["mis","MIS Reports"],["festivalThemes","Festival Themes"],["logout","Logout"]] :
      role === "field_investigator" ?
      [["dashboard","Dashboard"],["cases","Assigned Cases"],["updates","Submit Investigation"],["profile","My Profile"],["logout","Logout"]] :
      clientNav;

    var nav = document.getElementById("portalNav");
    nav.innerHTML = items.map(function (item) {
      return '<button type="button" data-view="' + escapeHtml(item[0]) + '">' + escapeHtml(item[1]) + "</button>";
    }).join("");
    nav.querySelectorAll("button").forEach(function (button) {
      button.addEventListener("click", function () {
        if (button.dataset.view === "logout") return logout();
        if (button.dataset.view === "password") {
          showNotice("Use the password reset email workflow from the login page or contact the administrator to change a credential.", "error");
          return;
        }
        if (button.dataset.view === "reports") {
          showView("reports");
          loadReports();
          return;
        }
        if (button.dataset.view === "festivalThemes") {
          showView("festivalThemes");
          loadFestivalAdmin().catch(function (error) {
            console.error(error);
            showNotice(error.message || "The festival calendar could not be loaded.", "error");
          });
          return;
        }
        if (button.dataset.view === "profile" || button.dataset.view === "notifications") {
          showNotice("This module is provisioned by the database. Secure data operations are shown once the corresponding migration and account setup are complete.", "error");
          return;
        }
        showView(button.dataset.view);
      });
    });
  }

  function renderStats() {
    var total = cases.length;
    var submitted = cases.filter(function (item) { return item.status === "Submitted"; }).length;
    var progress = cases.filter(function (item) { return item.status === "In Progress"; }).length;
    var completed = cases.filter(function (item) { return item.status === "Completed"; }).length;
    var onHold = cases.filter(function (item) { return item.status === "On Hold"; }).length;
    var labels = profile.role === "super_admin" ?
      [["Organisations",organisationCount],["Active clients",activeOrganisationCount],["Total cases",total],["Completed",completed]] :
      [["Total cases",total],["Submitted",submitted],["In progress",progress],["Completed",completed]];
    document.getElementById("statsGrid").innerHTML = labels.map(function (item) {
      return '<article class="stat-card"><span>' + escapeHtml(item[0]) + '</span><strong>' + escapeHtml(item[1]) + "</strong></article>";
    }).join("");
  }

  function renderTable(bodyId, rows, emptyText) {
    var body = document.getElementById(bodyId);
    if (!rows.length) {
      body.innerHTML = '<tr class="empty-row"><td colspan="6">' + escapeHtml(emptyText) + "</td></tr>";
      return;
    }
    body.innerHTML = rows.map(function (item) {
      return "<tr><td>" + escapeHtml(item.case_id) + "</td><td>" + escapeHtml(item.applicant_name) +
        "</td><td>" + escapeHtml(item.verification_type) + '</td><td><span class="status-pill ' + statusClass(item.status) + '">' +
        escapeHtml(item.status) + "</span></td><td>" + escapeHtml(formatDate(item.submitted_at || item.created_at)) +
        '</td><td><button class="link-button" type="button" data-case-detail="' + escapeHtml(item.id) + '">View</button></td></tr>';
    }).join("");
    body.querySelectorAll("[data-case-detail]").forEach(function (button) {
      button.addEventListener("click", function () { openCaseDetail(button.dataset.caseDetail); });
    });
  }

  function filterCases() {
    var id = document.getElementById("caseFilterId").value.trim().toLowerCase();
    var name = document.getElementById("caseFilterName").value.trim().toLowerCase();
    var type = document.getElementById("caseFilterType").value;
    var status = document.getElementById("caseFilterStatus").value;
    var filtered = cases.filter(function (item) {
      return (!id || String(item.case_id).toLowerCase().includes(id)) &&
        (!name || String(item.applicant_name).toLowerCase().includes(name)) &&
        (!type || item.verification_type === type) &&
        (!status || item.status === status);
    });
    renderTable("allCases", filtered, "No matching cases found.");
  }

  function openCaseDetail(caseUuid) {
    var item = cases.find(function (entry) { return entry.id === caseUuid; });
    if (!item) return;
    document.querySelectorAll(".view").forEach(function (view) { view.classList.remove("active"); });
    document.getElementById("detailView").classList.add("active");
    document.getElementById("detailTitle").textContent = item.case_id;
    document.getElementById("detailSubtitle").textContent = item.applicant_name;
    var fields = [
      ["Client reference",item.client_reference],["Applicant",item.applicant_name],
      ["Verification type",item.verification_type],["Submitted",formatDate(item.submitted_at)],
      ["Current status",item.status],["Last updated",formatDate(item.updated_at)],
      ["Complete address",item.complete_address],["Relevant remarks",item.special_remarks]
    ];
    document.getElementById("detailGrid").innerHTML = fields.map(function (field) {
      return '<article class="detail-item"><span>' + escapeHtml(field[0]) + '</span><strong>' + escapeHtml(field[1] || "-") + "</strong></article>";
    }).join("");
    client.from("case_status_history").select("previous_status,new_status,remarks,changed_at").eq("case_id",caseUuid).order("changed_at",{ascending:true}).then(function (result) {
      var timeline = result.data || [];
      document.getElementById("statusTimeline").innerHTML = timeline.length ? timeline.map(function (entry) {
        return '<div class="timeline-item"><strong>' + escapeHtml(entry.new_status) + '</strong><small>' + escapeHtml(formatDate(entry.changed_at)) + (entry.remarks ? " - " + escapeHtml(entry.remarks) : "") + "</small></div>";
      }).join("") : '<div class="timeline-item"><strong>' + escapeHtml(item.status) + "</strong><small>No additional history available.</small></div>";
    });
  }

  function loadCases() {
    return client.from("cases").select("*").order("created_at", { ascending:false }).limit(300).then(function (result) {
      if (result.error) throw result.error;
      cases = result.data || [];
      renderStats();
      renderTable("recentCases", cases.slice(0,10), "No cases have been submitted yet.");
      filterCases();
    });
  }

  function loadReports() {
    var query = client.from("verification_reports").select("*,cases(case_id)").order("created_at",{ascending:false});
    if (profile.role !== "super_admin") query = query.eq("approval_status","Approved");
    query.then(function (result) {
      if (result.error) throw result.error;
      var reports = result.data || [];
      var body = document.getElementById("reportsTable");
      if (!reports.length) {
        body.innerHTML = '<tr class="empty-row"><td colspan="5">No approved reports are available.</td></tr>';
        return;
      }
      body.innerHTML = reports.map(function (report) {
        var caseId = report.cases && report.cases.case_id ? report.cases.case_id : "-";
        return "<tr><td>" + escapeHtml(caseId) + "</td><td>" + escapeHtml(report.verification_outcome || "-") +
          "</td><td>" + escapeHtml(formatDate(report.approval_date)) +
          '</td><td><span class="status-pill ' + (report.approval_status === "Approved" ? "completed" : "") + '">' +
          escapeHtml(report.approval_status) + '</span></td><td>' +
          (report.storage_path && report.approval_status === "Approved" ? '<button class="link-button" type="button" data-report-download="' + escapeHtml(report.id) + '" data-report-path="' + escapeHtml(report.storage_path) + '">Download</button>' : "-") +
          "</td></tr>";
      }).join("");
      body.querySelectorAll("[data-report-download]").forEach(function (button) {
        button.addEventListener("click", function () {
          client.storage.from("skrm-private-cases").createSignedUrl(button.dataset.reportPath,300).then(function (signed) {
            if (signed.error) throw signed.error;
            window.open(signed.data.signedUrl,"_blank","noopener");
          }).catch(function (error) { showNotice(error.message || "Report could not be downloaded.", "error"); });
        });
      });
    }).catch(function (error) { showNotice(error.message || "Reports could not be loaded.", "error"); });
  }

  function validateFiles(fileInput) {
    var allowed = [".pdf",".jpg",".jpeg",".png"];
    for (var i = 0; i < fileInput.files.length; i++) {
      var file = fileInput.files[i];
      var name = file.name.toLowerCase();
      var extension = name.substring(name.lastIndexOf("."));
      if (allowed.indexOf(extension) === -1) throw new Error("Only PDF, JPG, JPEG and PNG files are allowed.");
      if (file.size > 10 * 1024 * 1024) throw new Error("Each supporting document must be 10 MB or smaller.");
    }
  }

  function collectPayload() {
    var form = document.getElementById("caseForm");
    var data = new FormData(form);
    var payload = {};
    data.forEach(function (value, key) { payload[key] = typeof value === "string" ? value.trim() : value; });
    payload.status = activeCaseAction;
    payload.p_organisation_id = organisation.id;
    payload.created_by = session.user.id;
    payload.submitted_at = activeCaseAction === "Submitted" ? new Date().toISOString() : null;
    return payload;
  }

  function uploadCaseDocuments(caseUuid, caseId) {
    var categories = [
      ["identityFiles","Identity Documents"],
      ["addressFiles","Address Proof"],
      ["businessFiles","Business Documents"],
      ["applicationFiles","Application Documents"],
      ["otherFiles","Other Supporting Documents"]
    ];
    var uploads = [];

    categories.forEach(function (category) {
      var input = document.getElementById(category[0]);
      for (var i = 0; i < input.files.length; i++) {
        var file = input.files[i];
        (function (categoryName, fileToUpload) {
          var safeName = fileToUpload.name.replace(/[^a-zA-Z0-9._-]/g,"_");
          var path = organisation.id + "/" + caseUuid + "/" + categoryName.replace(/[^a-zA-Z0-9]+/g,"-").toLowerCase() + "/" + Date.now() + "-" + safeName;
          uploads.push(client.storage.from("skrm-private-cases").upload(path,fileToUpload,{
            contentType:fileToUpload.type,
            upsert:false
          }).then(function (uploadResult) {
            if (uploadResult.error) throw uploadResult.error;
            return client.from("case_documents").insert({
              case_id:caseUuid,
              organisation_id:organisation.id,
              document_category:categoryName,
              file_name:fileToUpload.name,
              storage_path:uploadResult.data.path,
              mime_type:fileToUpload.type,
              file_size:fileToUpload.size,
              created_by:session.user.id
            });
          }).then(function (documentResult) {
            if (documentResult.error) throw documentResult.error;
          }));
        })(category[1], file);
      }
    });
    return Promise.all(uploads);
  }

  function festivalApi() {
    var api = window.SK && window.SK.FestivalThemes;
    if (!api) throw new Error("Festival theme support is not available.");
    return api;
  }

  function dateParts(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (!match) throw new Error("Enter a valid festival date.");
    return { year:Number(match[1]), month:Number(match[2]), day:Number(match[3]) };
  }

  function dateAtISTMidnight(value) {
    var parts = dateParts(value);
    var date = festivalApi().istMidnight(parts.year, parts.month, parts.day);
    if (festivalApi().dateString(date) !== value) throw new Error("Enter a valid festival date.");
    return date.toISOString();
  }

  function addDaysToDateInput(value, days) {
    var parts = dateParts(value);
    return festivalApi().dateString(festivalApi().istMidnight(parts.year, parts.month, parts.day + days));
  }

  function durationBetweenDates(start, end) {
    var startParts = dateParts(start);
    var endParts = dateParts(end);
    return Math.round((Date.UTC(endParts.year, endParts.month - 1, endParts.day) -
      Date.UTC(startParts.year, startParts.month - 1, startParts.day)) / 86400000);
  }

  function populateFestivalPresets() {
    var select = document.getElementById("festivalPreset");
    if (select.options.length) return;
    festivalApi().presets.forEach(function (preset) {
      var option = document.createElement("option");
      option.value = preset.slug;
      option.textContent = preset.name;
      select.appendChild(option);
    });
    select.value = "custom";
  }

  function setFestivalDatesFromDuration() {
    var start = document.getElementById("festivalStartDate").value;
    var days = Number(document.getElementById("festivalDuration").value);
    if (!start || !Number.isInteger(days) || days < 1 || days > 60) return;
    document.getElementById("festivalEndDate").value = addDaysToDateInput(start, days);
  }

  function resetFestivalForm() {
    var form = document.getElementById("festivalForm");
    form.reset();
    editingFestival = null;
    document.getElementById("festivalRecordId").value = "";
    document.getElementById("festivalFormHeading").textContent = "Add a festival";
    document.getElementById("festivalSaveButton").textContent = "Save festival";
    document.getElementById("festivalCancelEdit").hidden = true;
    document.getElementById("festivalPreset").value = "custom";
    document.getElementById("festivalStartDate").value = festivalApi().dateString(new Date());
    document.getElementById("festivalDuration").value = String(festivalApi().defaultDurationDays);
    setFestivalDatesFromDuration();
    updateFestivalPreview();
  }

  function formatFestivalDate(value) {
    var date = new Date(value);
    return isNaN(date.getTime()) ? "-" : new Intl.DateTimeFormat("en-IN", {
      timeZone:"Asia/Kolkata", day:"2-digit", month:"short", year:"numeric"
    }).format(date);
  }

  function renderFestivalCalendar() {
    var body = document.getElementById("festivalCalendarRows");
    var now = new Date();
    var active = festivalApi().resolveActiveFestival(now, festivalRecords, festivalPaused);
    var activeStatus = document.getElementById("festivalActiveStatus");
    activeStatus.textContent = festivalPaused ? "Automatic festival themes are paused; the corporate theme is active." :
      active ? active.greeting + " — " + active.name : "No festival theme is active; the corporate theme is active.";
    document.getElementById("festivalPauseButton").textContent = festivalPaused ? "Resume festival calendar" : "Pause festival themes";
    var rows = festivalRecords.filter(function (record) {
      return new Date(record.active_until) > now;
    });
    if (!rows.length) {
      body.innerHTML = '<tr class="empty-row"><td colspan="6">No upcoming festivals are configured. Add verified dates for the next festival calendar.</td></tr>';
      return;
    }
    body.innerHTML = rows.map(function (record) {
      var withinPeriod = new Date(record.active_from) <= now && now < new Date(record.active_until);
      var isWinner = active && active.id === "calendar:" + record.id;
      var status = !record.enabled ? "Disabled" : festivalPaused && withinPeriod ? "Paused" :
        isWinner ? "Active" : withinPeriod ? "Overridden by priority" : "Upcoming";
      return "<tr><td>" + escapeHtml(record.name) + "</td><td>" + escapeHtml(formatFestivalDate(record.active_from)) +
        "</td><td>" + escapeHtml(formatFestivalDate(record.active_until)) + "</td><td>" + escapeHtml(record.priority) +
        "</td><td>" + escapeHtml(status) + '</td><td><div class="festival-row-actions">' +
        '<button class="link-button" type="button" data-festival-action="edit" data-festival-id="' + escapeHtml(record.id) + '">Edit</button>' +
        '<button class="link-button" type="button" data-festival-action="' + (record.enabled ? "disable" : "enable") + '" data-festival-id="' + escapeHtml(record.id) + '">' + (record.enabled ? "Disable" : "Enable") + "</button>" +
        (record.enabled ? '<button class="link-button" type="button" data-festival-action="activate" data-festival-id="' + escapeHtml(record.id) + '">Activate now</button>' : "") +
        "</div></td></tr>";
    }).join("");
    body.querySelectorAll("[data-festival-action]").forEach(function (button) {
      button.addEventListener("click", function () {
        handleFestivalAction(button.dataset.festivalAction, button.dataset.festivalId).catch(function (error) {
          console.error(error);
          showNotice(error.message || "The festival action could not be completed.", "error");
        });
      });
    });
  }

  function loadFestivalAdmin() {
    if (!profile || profile.role !== "super_admin") return Promise.reject(new Error("Festival settings are restricted to Super Admins."));
    populateFestivalPresets();
    return Promise.all([
      client.from("festival_calendar").select("*").order("active_from", { ascending:true }),
      client.from("festival_settings").select("theme_paused").eq("id", 1).maybeSingle()
    ]).then(function (results) {
      if (results[0].error) throw results[0].error;
      if (results[1].error) throw results[1].error;
      festivalRecords = results[0].data || [];
      festivalPaused = Boolean(results[1].data && results[1].data.theme_paused);
      renderFestivalCalendar();
    });
  }

  function updateFestivalPreview() {
    var preview = document.getElementById("festivalPreview");
    if (!preview) return;
    var preset = festivalApi().getPreset(document.getElementById("festivalPreset").value);
    var greeting = document.getElementById("festivalGreeting").value.trim() ||
      document.getElementById("festivalName").value.trim() || "Festival greeting";
    preview.style.setProperty("--festival-preview-accent", preset.colors.accent1);
    preview.style.setProperty("--festival-preview-border", preset.colors.headerBorder);
    preview.style.setProperty("--festival-preview-bg", preset.colors.headerBg);
    preview.querySelector("span").textContent = greeting;
  }

  function editFestival(record) {
    editingFestival = record;
    document.getElementById("festivalRecordId").value = record.id;
    document.getElementById("festivalPreset").value = festivalApi().presets.some(function (preset) {
      return preset.slug === record.slug;
    }) ? record.slug : "custom";
    document.getElementById("festivalName").value = record.name;
    document.getElementById("festivalStartDate").value = festivalApi().dateString(new Date(record.active_from));
    document.getElementById("festivalEndDate").value = festivalApi().dateString(new Date(record.active_until));
    document.getElementById("festivalDuration").value = String(record.duration_days || festivalApi().defaultDurationDays);
    document.getElementById("festivalPriority").value = String(record.priority || 0);
    document.getElementById("festivalGreeting").value = record.greeting || "";
    document.getElementById("festivalDecoration").value = record.decoration || "sparks";
    document.getElementById("festivalAnimation").value = record.animation || "none";
    document.getElementById("festivalEnabled").checked = Boolean(record.enabled);
    document.getElementById("festivalFormHeading").textContent = "Edit " + record.name;
    document.getElementById("festivalSaveButton").textContent = "Update festival";
    document.getElementById("festivalCancelEdit").hidden = false;
    document.getElementById("festivalDecorationFile").value = "";
    updateFestivalPreview();
    document.getElementById("festivalForm").scrollIntoView({ behavior:"smooth", block:"start" });
  }

  function uploadFestivalDecoration(file, slug) {
    if (!file) return Promise.resolve("");
    if (["image/png","image/jpeg","image/webp"].indexOf(file.type) < 0 || file.size > 2 * 1024 * 1024) {
      return Promise.reject(new Error("Choose a PNG, JPG or WebP image no larger than 2 MB."));
    }
    var safeSlug = slug.replace(/[^a-z0-9-]/g, "-");
    var path = safeSlug + "/" + Date.now() + "-" + Math.random().toString(36).slice(2) + "." +
      (file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg");
    return client.storage.from("festival-decorations").upload(path, file, {
      cacheControl:"3600", upsert:false, contentType:file.type
    }).then(function (result) {
      if (result.error) throw result.error;
      return client.storage.from("festival-decorations").getPublicUrl(result.data.path).data.publicUrl;
    });
  }

  function saveFestival(event) {
    event.preventDefault();
    if (!profile || profile.role !== "super_admin") {
      showNotice("Festival settings are restricted to Super Admins.", "error");
      return;
    }
    var startDate = document.getElementById("festivalStartDate").value;
    var endDate = document.getElementById("festivalEndDate").value;
    var duration = Number(document.getElementById("festivalDuration").value);
    var priority = Number(document.getElementById("festivalPriority").value);
    if (!Number.isInteger(duration) || duration < 1 || duration > 60 ||
        !Number.isInteger(priority) || priority < 0 || priority > 1000 ||
        durationBetweenDates(startDate, endDate) !== duration) {
      showNotice("Set a valid duration, priority and expiry date later than the activation date.", "error");
      return;
    }
    var selectedSlug = document.getElementById("festivalPreset").value;
    var name = document.getElementById("festivalName").value.trim();
    var slug = selectedSlug !== "custom" ? selectedSlug :
      editingFestival && editingFestival.slug === "custom" ? editingFestival.slug :
      name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
    if (!name || !slug) {
      showNotice("Enter a festival name and a valid date.", "error");
      return;
    }
    var preset = festivalApi().getPreset(selectedSlug);
    var file = document.getElementById("festivalDecorationFile").files[0];
    var festivalDate = dateParts(startDate);
    var saveButton = document.getElementById("festivalSaveButton");
    saveButton.disabled = true;
    saveButton.textContent = "Saving...";
    uploadFestivalDecoration(file, slug).then(function (uploadedUrl) {
      var oldTheme = editingFestival && editingFestival.theme_config ? editingFestival.theme_config : {};
      var themeConfig = {
        colors: preset.colors,
        decorationUrl: uploadedUrl || oldTheme.decorationUrl || ""
      };
      var record = {
        name:name,
        slug:slug,
        festival_type:selectedSlug === "custom" ? "custom" :
          ["new-year","sankranti","republic-day","independence-day","christmas","good-friday","easter"].indexOf(selectedSlug) >= 0 ? "solar" : "lunar",
        month:festivalDate.month,
        day:festivalDate.day,
        year:festivalDate.year,
        active_from:dateAtISTMidnight(startDate),
        active_until:dateAtISTMidnight(endDate),
        duration_days:duration,
        priority:priority,
        enabled:document.getElementById("festivalEnabled").checked,
        greeting:document.getElementById("festivalGreeting").value.trim(),
        decoration:document.getElementById("festivalDecoration").value,
        animation:document.getElementById("festivalAnimation").value,
        theme_config:themeConfig,
        updated_at:new Date().toISOString()
      };
      var query = editingFestival ?
        client.from("festival_calendar").update(record).eq("id", editingFestival.id) :
        client.from("festival_calendar").insert(record);
      return query.then(function (result) {
        if (result.error) throw result.error;
        showNotice("Festival theme saved.", "success");
        resetFestivalForm();
        return loadFestivalAdmin();
      });
    }).catch(function (error) {
      console.error(error);
      showNotice(error.message || "The festival theme could not be saved.", "error");
    }).finally(function () {
      saveButton.disabled = false;
      saveButton.textContent = editingFestival ? "Update festival" : "Save festival";
    });
  }

  function handleFestivalAction(action, id) {
    var record = festivalRecords.find(function (item) { return item.id === id; });
    if (!record) return Promise.reject(new Error("The selected festival is no longer available."));
    if (action === "edit") {
      editFestival(record);
      return Promise.resolve();
    }
    if (action === "activate") {
      var now = new Date();
      record = Object.assign({}, record, {
        active_from:now.toISOString(),
        active_until:new Date(now.getTime() + (Number(record.duration_days) || 7) * 86400000).toISOString()
      });
      return client.from("festival_calendar").update({
        active_from:record.active_from, active_until:record.active_until, enabled:true, updated_at:now.toISOString()
      }).eq("id",id).then(function (result) {
        if (result.error) throw result.error;
        return loadFestivalAdmin();
      });
    }
    if (action === "enable" || action === "disable") {
      return client.from("festival_calendar").update({
        enabled:action === "enable", updated_at:new Date().toISOString()
      }).eq("id",id).then(function (result) {
        if (result.error) throw result.error;
        return loadFestivalAdmin();
      });
    }
    return Promise.reject(new Error("Unsupported festival action."));
  }

  function setFestivalPause(paused) {
    if (!profile || profile.role !== "super_admin") return Promise.reject(new Error("Festival settings are restricted to Super Admins."));
    return client.from("festival_settings").update({
      theme_paused:paused, updated_at:new Date().toISOString(), updated_by:session.user.id
    }).eq("id",1).then(function (result) {
      if (result.error) throw result.error;
      return loadFestivalAdmin();
    });
  }

  function submitCase(event) {
    if (event) event.preventDefault();
    var form = document.getElementById("caseForm");
    if (activeCaseAction !== "Draft" && !form.reportValidity()) return;
    try {
      ["identityFiles","addressFiles","businessFiles","applicationFiles","otherFiles"].forEach(function (id) { validateFiles(document.getElementById(id)); });
    } catch (error) {
      showNotice(error.message, "error");
      return;
    }
    var button = activeCaseAction === "Draft" ? document.getElementById("saveDraft") : document.getElementById("submitCase");
    button.disabled = true;
    button.textContent = "Saving...";
    var payload = collectPayload();
    client.rpc("create_portal_case", payload).then(function (result) {
      if (result.error) throw result.error;
      var caseId = result.data && result.data.case_id;
      var caseUuid = result.data && result.data.id;
      if (!caseId) throw new Error("The case was not created because no case number was returned.");
      return uploadCaseDocuments(caseUuid, caseId).then(function () {
        form.reset();
        showNotice(activeCaseAction === "Draft" ? "Draft saved successfully. Case ID: " + caseId : "Case submitted successfully. Case ID: " + caseId, "success");
        activeCaseAction = "Submitted";
        return loadCases();
      }).then(function () { showView("dashboard"); });
    }).catch(function (error) {
      console.error(error);
      showNotice(error.message || "The case could not be saved.", "error");
    }).finally(function () {
      button.disabled = false;
      button.textContent = activeCaseAction === "Draft" ? "Save as draft" : "Submit case";
    });
  }

  function logout() {
    client.auth.signOut().finally(function () { window.location.replace("./client-login.html"); });
  }

  async function initialise() {
    if (!config.url || !config.publishableKey || !window.supabase) {
      document.body.innerHTML = '<main style="max-width:680px;margin:15vh auto;padding:24px;font-family:system-ui"><h1>Portal configuration required</h1><p>Set the Supabase project URL and publishable key in config.js, then apply the SQL migration.</p><a href="./client-login.html">Return to login</a></main>';
      return;
    }
    client = window.supabase.createClient(config.url, config.publishableKey);
    var sessionResult = await client.auth.getSession();
    session = sessionResult.data && sessionResult.data.session;
    if (!session) { window.location.replace("./client-login.html"); return; }

    var profileResult = await client.from("profiles").select("id,full_name,role,active").eq("id",session.user.id).maybeSingle();
    if (profileResult.error || !profileResult.data || !profileResult.data.active) {
      await client.auth.signOut();
      window.location.replace("./client-login.html");
      return;
    }
    profile = profileResult.data;

    var memberResult = await client.from("organization_members").select("organisation_id,organizations(id,name)").eq("user_id",session.user.id).eq("active",true).maybeSingle();
    organisation = memberResult.data && memberResult.data.organizations;

    document.getElementById("sidebarName").textContent = profile.full_name || session.user.email;
    document.getElementById("sidebarRole").textContent = profile.role.replace(/_/g," ");
    document.getElementById("organisationName").value = organisation ? organisation.name : "";
    document.getElementById("clientUserName").value = profile.full_name || session.user.email;
    document.getElementById("dashboardHeading").textContent = profile.role === "super_admin" ? "Administration dashboard" :
      profile.role === "field_investigator" ? "Investigator dashboard" : "Organisation dashboard";
    document.getElementById("initiateCaseButton").style.display = profile.role === "client_user" ? "" : "none";
    shell.hidden = false;
    renderNav();

    await loadCases();
    if (profile.role === "super_admin") {
      var organisationsResult = await client.from("organizations").select("id,active");
      if (!organisationsResult.error) {
        var organisations = organisationsResult.data || [];
        organisationCount = organisations.length;
        activeOrganisationCount = organisations.filter(function (item) { return item.active; }).length;
        renderStats();
      }
    }
  }

  document.getElementById("menuButton").addEventListener("click", function () {
    var isOpen = document.getElementById("portalSidebar").classList.toggle("open");
    this.setAttribute("aria-expanded", String(isOpen));
  });
  document.getElementById("logoutButton").addEventListener("click", logout);
  document.getElementById("initiateCaseButton").addEventListener("click", function () { showView("newCase"); });
  document.getElementById("viewAllCases").addEventListener("click", function () { showView("cases"); });
  document.getElementById("backToCases").addEventListener("click", function () { showView("cases"); });
  document.getElementById("cancelCase").addEventListener("click", function () { document.getElementById("caseForm").reset(); showView("dashboard"); });
  document.getElementById("saveDraft").addEventListener("click", function () {
    activeCaseAction = "Draft";
    submitCase();
  });
  document.getElementById("caseForm").addEventListener("submit", function (event) { activeCaseAction = "Submitted"; submitCase(event); });
  ["caseFilterId","caseFilterName","caseFilterType","caseFilterStatus"].forEach(function (id) {
    document.getElementById(id).addEventListener(id.indexOf("FilterType") >= 0 || id.indexOf("FilterStatus") >= 0 ? "change" : "input", filterCases);
  });
  document.getElementById("clearCaseFilters").addEventListener("click", function () {
    ["caseFilterId","caseFilterName","caseFilterType","caseFilterStatus"].forEach(function (id) { document.getElementById(id).value = ""; });
    filterCases();
  });
  document.getElementById("festivalForm").addEventListener("submit", function (event) {
    try {
      saveFestival(event);
    } catch (error) {
      showNotice(error.message || "Enter valid festival details.", "error");
    }
  });
  document.getElementById("festivalPreset").addEventListener("change", function () {
    var preset = festivalApi().getPreset(this.value);
    if (this.value !== "custom" && !editingFestival) {
      var selectedPreset = festivalApi().presets.find(function (item) { return item.slug === this.value; }, this);
      if (selectedPreset) document.getElementById("festivalName").value = selectedPreset.name;
      document.getElementById("festivalGreeting").value = preset.greeting;
      document.getElementById("festivalPriority").value = String(preset.priority);
      document.getElementById("festivalDecoration").value = preset.decoration;
      document.getElementById("festivalAnimation").value = preset.animation;
    }
    updateFestivalPreview();
  });
  ["festivalName","festivalGreeting"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", updateFestivalPreview);
  });
  document.getElementById("festivalStartDate").addEventListener("change", setFestivalDatesFromDuration);
  document.getElementById("festivalDuration").addEventListener("input", setFestivalDatesFromDuration);
  document.getElementById("festivalEndDate").addEventListener("change", function () {
    var start = document.getElementById("festivalStartDate").value;
    if (!start || !this.value) return;
    try {
      var days = durationBetweenDates(start, this.value);
      if (days > 0 && days <= 60) document.getElementById("festivalDuration").value = String(days);
    } catch (error) {
      showNotice(error.message || "Enter valid festival dates.", "error");
    }
  });
  document.getElementById("festivalPreviewButton").addEventListener("click", updateFestivalPreview);
  document.getElementById("festivalResetForm").addEventListener("click", resetFestivalForm);
  document.getElementById("festivalCancelEdit").addEventListener("click", resetFestivalForm);
  document.getElementById("refreshFestivalCalendar").addEventListener("click", function () {
    loadFestivalAdmin().catch(function (error) {
      console.error(error);
      showNotice(error.message || "The festival calendar could not be refreshed.", "error");
    });
  });
  document.getElementById("festivalPauseButton").addEventListener("click", function () {
    setFestivalPause(!festivalPaused).catch(function (error) {
      console.error(error);
      showNotice(error.message || "The festival calendar setting could not be changed.", "error");
    });
  });
  document.getElementById("restoreDefaultTheme").addEventListener("click", function () {
    setFestivalPause(true).then(function () {
      showNotice("The corporate default theme has been restored. Resume the calendar to reactivate scheduled festivals.", "success");
    }).catch(function (error) {
      console.error(error);
      showNotice(error.message || "The default theme could not be restored.", "error");
    });
  });

  initialise().catch(function (error) {
    console.error(error);
    document.body.innerHTML = '<main style="max-width:680px;margin:15vh auto;padding:24px;font-family:system-ui"><h1>Portal unavailable</h1><p>' + escapeHtml(error.message) + '</p><a href="./client-login.html">Return to login</a></main>';
  });
})();
