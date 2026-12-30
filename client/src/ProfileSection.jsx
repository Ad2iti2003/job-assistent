import { IconCheck, IconFile, IconTrash, IconUpload, IconUser } from "./icons.jsx";

const DOC_FIELDS = [
  { type: "resume", label: "Resume", accept: ".pdf,.docx,.txt,.md", hint: "PDF, DOCX, TXT, MD" },
  { type: "photo", label: "Passport Photo", accept: ".jpg,.jpeg,.png,.webp", hint: "JPG, PNG, WEBP" },
  { type: "signature", label: "Signature", accept: ".jpg,.jpeg,.png,.webp", hint: "JPG, PNG, WEBP" },
  { type: "aadhaar", label: "Aadhaar Card", accept: ".pdf,.jpg,.jpeg,.png", hint: "Local only • Never sent to LLM" },
  { type: "marksheet10", label: "Class 10 Marksheet", accept: ".pdf,.jpg,.jpeg,.png", hint: "PDF, JPG, PNG" },
  { type: "marksheet12", label: "Class 12 Marksheet", accept: ".pdf,.jpg,.jpeg,.png", hint: "PDF, JPG, PNG" },
  { type: "marksheetGrad", label: "Graduation Marksheet", accept: ".pdf,.jpg,.jpeg,.png", hint: "PDF, JPG, PNG" },
];

function Field({ label, value, onChange, type = "text", placeholder = "" }) {
  return (
    <label>
      <span>{label}</span>
      <input type={type} value={value || ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function AddressFields({ data, onChange }) {
  const set = (k) => (v) => onChange({ ...data, [k]: v });
  return (
    <div className="grid-2">
      <Field label="Care Of (C/O)" value={data.careOf} onChange={set("careOf")} />
      <Field label="Apartment / House No." value={data.apartment} onChange={set("apartment")} />
      <Field label="Address Line 1" value={data.addressLine1} onChange={set("addressLine1")} />
      <Field label="2nd Address Line" value={data.addressLine2} onChange={set("addressLine2")} />
      <Field label="District" value={data.district} onChange={set("district")} />
      <Field label="City / Town" value={data.city} onChange={set("city")} />
      <Field label="State" value={data.state} onChange={set("state")} />
      <Field label="PIN / Postal Code" value={data.postalCode} onChange={set("postalCode")} />
      <Field label="Country" value={data.country} onChange={set("country")} />
    </div>
  );
}

export default function ProfileSection({
  profile,
  setProfile,
  docs,
  busy,
  savedFieldCount = 0,
  onSave,
  onUploadDoc,
  onDeleteDoc,
}) {
  const setSection = (section, patch) =>
    setProfile({ ...profile, [section]: { ...profile[section], ...patch } });
  const setEdu = (level, patch) =>
    setProfile({ ...profile, education: { ...profile.education, [level]: { ...profile.education[level], ...patch } } });

  const p = profile.personal;
  const g = profile.education.graduation;
  const c10 = profile.education.class10;
  const c12 = profile.education.class12;
  const car = profile.career;

  const docCount = Object.keys(docs).length;
  const completeness = Math.min(100, Math.round(((savedFieldCount / 28) * 0.7 + (docCount / DOC_FIELDS.length) * 0.3) * 100));

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-kicker"><IconUser size={13} /> Local Privacy-First Vault</div>
          <h1 className="page-title">My Profile &amp; Documents</h1>
          <p className="page-subtitle">
            Stored strictly on your computer in <code>server/data/</code> (gitignored). Sensitive ID numbers like Aadhaar are never sent to the LLM.
          </p>
        </div>
        <button type="button" onClick={onSave} disabled={!!busy}>
          <IconCheck size={15} /> Save Profile
        </button>
      </div>

      <div className="workspace-split">
        <aside className="settings-sidebar">
          <div className="cobalt-summary-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3>Vault Readiness</h3>
              <strong style={{ fontSize: "1.15rem" }}>{completeness}%</strong>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${completeness}%` }} />
            </div>
            <p>{savedFieldCount} fields saved • {docCount}/{DOC_FIELDS.length} documents uploaded</p>
            <button
              type="button"
              onClick={onSave}
              disabled={!!busy}
              style={{ width: "100%", background: "#fff", color: "var(--primary)", marginTop: 4 }}
            >
              Save Changes
            </button>
          </div>

          <nav className="anchor-nav" aria-label="Profile sections">
            <a href="#sec-personal" className="anchor-link"><span>Personal Details</span><span>→</span></a>
            <a href="#sec-address" className="anchor-link"><span>Addresses</span><span>→</span></a>
            <a href="#sec-education" className="anchor-link"><span>Education</span><span>→</span></a>
            <a href="#sec-career" className="anchor-link"><span>Career &amp; Links</span><span>→</span></a>
            <a href="#sec-vault" className="anchor-link"><span>Document Vault</span><span>{docCount}/7</span></a>
          </nav>
        </aside>

        <div className="workspace-content">
          <section className="card" id="sec-personal">
            <div className="panel-head">
              <h2>Personal Details</h2>
              <span className="badge lavender">Auto-synced</span>
            </div>
            <div className="grid-3">
              <Field label="Full name" value={p.fullName} onChange={(v) => setSection("personal", { fullName: v })} />
              <Field label="First Name" value={p.firstName} onChange={(v) => setSection("personal", { firstName: v })} />
              <Field label="Middle Name" value={p.middleName} onChange={(v) => setSection("personal", { middleName: v })} />
              <Field label="Last Name" value={p.lastName} onChange={(v) => setSection("personal", { lastName: v })} />
              <Field label="Email" type="email" value={p.email} onChange={(v) => setSection("personal", { email: v })} />
              <Field label="Phone" value={p.phone} onChange={(v) => setSection("personal", { phone: v })} />
              <Field label="Alternate Phone" value={p.alternatePhone} onChange={(v) => setSection("personal", { alternatePhone: v })} />
              <Field label="Date of Birth" type="date" value={p.dateOfBirth} onChange={(v) => setSection("personal", { dateOfBirth: v })} />
              <Field label="Gender" value={p.gender} onChange={(v) => setSection("personal", { gender: v })} placeholder="Female / Male / Other" />
              <Field label="Category" value={p.category} onChange={(v) => setSection("personal", { category: v })} placeholder="General / OBC / SC / ST / EWS" />
              <Field label="Nationality" value={p.nationality} onChange={(v) => setSection("personal", { nationality: v })} />
              <Field label="Father's Name" value={p.fatherName} onChange={(v) => setSection("personal", { fatherName: v })} />
              <Field label="Mother's Name" value={p.motherName} onChange={(v) => setSection("personal", { motherName: v })} />
              <Field
                label="Aadhaar last 4 digits (optional)"
                value={p.aadhaarLast4}
                onChange={(v) => setSection("personal", { aadhaarLast4: v.replace(/\D/g, "").slice(0, 4) })}
                placeholder="e.g. 1234"
              />
            </div>
          </section>

          <section className="card" id="sec-address">
            <h2>Present Address</h2>
            <AddressFields data={profile.presentAddress} onChange={(addr) => setProfile({ ...profile, presentAddress: addr })} />
            <label className="check">
              <input type="checkbox" checked={profile.sameAsPresent} onChange={(e) => setProfile({ ...profile, sameAsPresent: e.target.checked })} />
              Permanent address is the same as present address
            </label>
            {!profile.sameAsPresent && (
              <>
                <h3>Permanent Address</h3>
                <AddressFields data={profile.permanentAddress} onChange={(addr) => setProfile({ ...profile, permanentAddress: addr })} />
              </>
            )}
          </section>

          <section className="card" id="sec-education">
            <h2>Education</h2>
            <h3>Graduation</h3>
            <div className="grid-3">
              <Field label="Degree" value={g.degree} onChange={(v) => setEdu("graduation", { degree: v })} placeholder="B.Tech / B.Sc / MCA" />
              <Field label="Major / Branch" value={g.major} onChange={(v) => setEdu("graduation", { major: v })} placeholder="Computer Science" />
              <Field label="School / College Name" value={g.school} onChange={(v) => setEdu("graduation", { school: v })} />
              <Field label="University" value={g.university} onChange={(v) => setEdu("graduation", { university: v })} />
              <Field label="Start Date Month" value={g.startMonth} onChange={(v) => setEdu("graduation", { startMonth: v })} placeholder="August" />
              <Field label="Start Date Year" value={g.startYear} onChange={(v) => setEdu("graduation", { startYear: v })} placeholder="2022" />
              <Field label="End Date Month" value={g.endMonth} onChange={(v) => setEdu("graduation", { endMonth: v })} placeholder="May" />
              <Field label="End Date Year" value={g.endYear} onChange={(v) => setEdu("graduation", { endYear: v })} placeholder="2026" />
              <Field label="Percentage / CGPA" value={g.percentage} onChange={(v) => setEdu("graduation", { percentage: v })} />
            </div>
            <h3>Class 12</h3>
            <div className="grid-2">
              <Field label="School Name" value={c12.school} onChange={(v) => setEdu("class12", { school: v })} />
              <Field label="Board" value={c12.board} onChange={(v) => setEdu("class12", { board: v })} placeholder="CBSE / ICSE / State" />
              <Field label="Passing Year" value={c12.year} onChange={(v) => setEdu("class12", { year: v })} />
              <Field label="Percentage / CGPA" value={c12.percentage} onChange={(v) => setEdu("class12", { percentage: v })} />
            </div>
            <h3>Class 10</h3>
            <div className="grid-2">
              <Field label="School Name" value={c10.school} onChange={(v) => setEdu("class10", { school: v })} />
              <Field label="Board" value={c10.board} onChange={(v) => setEdu("class10", { board: v })} placeholder="CBSE / ICSE / State" />
              <Field label="Passing Year" value={c10.year} onChange={(v) => setEdu("class10", { year: v })} />
              <Field label="Percentage / CGPA" value={c10.percentage} onChange={(v) => setEdu("class10", { percentage: v })} />
            </div>
          </section>

          <section className="card" id="sec-career">
            <h2>Career &amp; Links</h2>
            <div className="grid-2">
              <label>
                <span>Experience Level</span>
                <select
                  value={car.experienceLevel || "fresher"}
                  onChange={(e) => {
                    const level = e.target.value;
                    setSection("career", {
                      experienceLevel: level,
                      experienceYears: level === "fresher" ? "0" : (car.experienceYears === "0" ? "" : car.experienceYears),
                    });
                  }}
                >
                  <option value="fresher">Fresher (0 years)</option>
                  <option value="experienced">Experienced</option>
                </select>
              </label>
              {car.experienceLevel === "experienced" && (
                <Field
                  label="Years of experience"
                  type="number"
                  value={car.experienceYears}
                  onChange={(v) => setSection("career", { experienceYears: v })}
                  placeholder="e.g. 2"
                />
              )}
              <Field label="Title / Role" value={car.title} onChange={(v) => setSection("career", { title: v })} placeholder="Software Engineer" />
              <Field label="Current Company (if any)" value={car.currentCompany} onChange={(v) => setSection("career", { currentCompany: v })} />
              <Field label="Link 1 (Primary)" value={car.link1} onChange={(v) => setSection("career", { link1: v })} placeholder="https://linkedin.com/in/..." />
              <Field label="LinkedIn" value={car.linkedin} onChange={(v) => setSection("career", { linkedin: v })} />
              <Field label="GitHub" value={car.github} onChange={(v) => setSection("career", { github: v })} />
              <Field label="Portfolio" value={car.portfolio} onChange={(v) => setSection("career", { portfolio: v })} />
            </div>
            <div className="actions">
              <button type="button" onClick={onSave} disabled={!!busy}>
                <IconCheck size={15} /> Save Profile
              </button>
            </div>
          </section>

          <section className="card" id="sec-vault">
            <div className="panel-head">
              <div>
                <h2>Document Vault (local only)</h2>
                <div className="hint">
                  Saved on your machine in <code>server/data/docs/</code> and matched to file fields locally.
                </div>
              </div>
              <span className="badge green">{docCount}/{DOC_FIELDS.length} Uploaded</span>
            </div>

            <div className="docs-grid">
              {DOC_FIELDS.map(({ type, label, accept, hint }) => {
                const info = docs[type];
                return (
                  <div key={type} className={`doc-card ${info ? "uploaded" : ""}`}>
                    <div className="entity-top">
                      <span className={`entity-avatar ${info ? "tint-2" : "tint-0"}`} style={{ width: 38, height: 38 }}>
                        {info ? <IconCheck size={16} /> : <IconFile size={16} />}
                      </span>
                      <span className={`badge ${info ? "green" : "amber"}`}>
                        {info ? "Uploaded" : "Missing"}
                      </span>
                    </div>
                    <div>
                      <strong style={{ fontSize: "0.88rem" }}>{label}</strong>
                      <div className="hint" style={{ marginTop: 2 }}>
                        {info ? `${info.filename} • ${Math.max(1, Math.round(info.size / 1024))} KB` : hint}
                      </div>
                    </div>
                    <div className="entity-actions">
                      <label className="file-btn sm btn-grow">
                        <IconUpload size={13} /> {info ? "Replace" : "Upload"}
                        <input
                          type="file"
                          accept={accept}
                          disabled={!!busy}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) onUploadDoc(type, file);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      {info && (
                        <button type="button" className="ghost-danger" title="Remove document" disabled={!!busy} onClick={() => onDeleteDoc(type)}>
                          <IconTrash size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
