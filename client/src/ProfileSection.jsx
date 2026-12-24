const DOC_FIELDS = [
  { type: "resume", label: "Resume", accept: ".pdf,.docx,.txt,.md" },
  { type: "photo", label: "Passport Photo", accept: ".jpg,.jpeg,.png,.webp" },
  { type: "signature", label: "Signature", accept: ".jpg,.jpeg,.png,.webp" },
  { type: "aadhaar", label: "Aadhaar Card (local only)", accept: ".pdf,.jpg,.jpeg,.png" },
  { type: "marksheet10", label: "Class 10 Marksheet", accept: ".pdf,.jpg,.jpeg,.png" },
  { type: "marksheet12", label: "Class 12 Marksheet", accept: ".pdf,.jpg,.jpeg,.png" },
  { type: "marksheetGrad", label: "Graduation Marksheet", accept: ".pdf,.jpg,.jpeg,.png" },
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

export default function ProfileSection({ profile, setProfile, docs, busy, onSave, onUploadDoc, onDeleteDoc }) {
  const setSection = (section, patch) =>
    setProfile({ ...profile, [section]: { ...profile[section], ...patch } });
  const setEdu = (level, patch) =>
    setProfile({ ...profile, education: { ...profile.education, [level]: { ...profile.education[level], ...patch } } });

  const p = profile.personal;
  const g = profile.education.graduation;
  const c10 = profile.education.class10;
  const c12 = profile.education.class12;
  const car = profile.career;

  return (
    <>
      <section>
        <h2>Saved Personal Details</h2>
        <small className="hint">
          Saved locally in <code>server/data/profile.json</code> (gitignored) so you never have to re-type your details. Sensitive ID numbers like Aadhaar are <strong>never sent to the LLM</strong>.
        </small>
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
          <Field label="Aadhaar last 4 digits (optional)" value={p.aadhaarLast4} onChange={(v) => setSection("personal", { aadhaarLast4: v.replace(/\D/g, "").slice(0, 4) })} placeholder="e.g. 1234" />
        </div>
      </section>

      <section>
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

      <section>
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

      <section>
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
              label="How many years of experience?"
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
        <button onClick={onSave} disabled={!!busy}>Save Profile</button>
      </section>

      <section>
        <h2>Document Vault (stored locally only)</h2>
        <small className="hint">
          Files are saved only on your computer in <code>server/data/docs/</code> and matched to file-upload fields locally (never sent to the LLM).
        </small>
        <div className="docs-list">
          {DOC_FIELDS.map(({ type, label, accept }) => {
            const info = docs[type];
            return (
              <div key={type} className="doc-row">
                <div>
                  <strong>{label}</strong>
                  <div className="hint">
                    {info ? `${info.filename} (${Math.max(1, Math.round(info.size / 1024))} KB)` : "Not uploaded yet"}
                  </div>
                </div>
                <div className="actions">
                  <label className="file-btn">
                    {info ? "Replace" : "Upload"}
                    <input type="file" accept={accept} disabled={!!busy} onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onUploadDoc(type, file);
                      e.target.value = "";
                    }} />
                  </label>
                  {info && (
                    <button className="secondary" disabled={!!busy} onClick={() => onDeleteDoc(type)}>Remove</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
