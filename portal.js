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
      viewName === "reports" ? "reportsView" : "dashboardView");
    if (view) view.classList.add("active");
    document.getElementById("pageTitle").textContent = viewName === "newCase" ? "Initiate New Case" : viewName === "cases" ? "All Cases" : "Dashboard";
    document.querySelectorAll(".portal-nav button").forEach(function (button) { button.classList.remove("active"); });
    var active = document.querySelector('[data-view="' + viewName + '"]');
    if (active) active.classList.add("active");
    document.getElementById("portalSidebar").classList.remove("open");
    if (viewName === "completed") {
      document.getElementById("caseFilterStatus").value = "Completed";
      filterCases();
    }
  }

  function renderNav() {
    var role = profile.role;
    var items = role === "super_admin" ?
      [["dashboard","Dashboard"],["organisations","Client Organisations"],["users","Client User Management"],["cases","Case Management"],["investigators","Investigators"],["reports","Verification Reports"],["billing","Billing"],["mis","MIS Reports"],["logout","Logout"]] :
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

  document.getElementById("menuButton").addEventListener("click", function () { document.getElementById("portalSidebar").classList.toggle("open"); });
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

  initialise().catch(function (error) {
    console.error(error);
    document.body.innerHTML = '<main style="max-width:680px;margin:15vh auto;padding:24px;font-family:system-ui"><h1>Portal unavailable</h1><p>' + escapeHtml(error.message) + '</p><a href="./client-login.html">Return to login</a></main>';
  });
})();
