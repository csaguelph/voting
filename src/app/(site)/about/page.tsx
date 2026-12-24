import { Eye, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { Page } from "@/components/layouts/page";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AboutPage() {
	return (
		<Page
			width="narrow"
			title="Secure, Transparent, Fair"
			description="Our voting system supports ranked choice voting and is built on cryptographic principles and open-source transparency to ensure every vote counts and can be verified."
		>
			{/* Key Principles */}
			<div className="grid gap-4 sm:grid-cols-3">
				<Card>
					<CardHeader>
						<ShieldCheck className="size-6 text-primary" aria-hidden="true" />
						<CardTitle className="basis-full">Security First</CardTitle>
					</CardHeader>
					<CardContent>
						<p className="text-muted-foreground">
							Military-grade cryptography protects every vote from tampering and
							unauthorized access.
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<Eye className="size-6 text-primary" aria-hidden="true" />
						<CardTitle className="basis-full">Full Transparency</CardTitle>
					</CardHeader>
					<CardContent>
						<p className="text-muted-foreground">
							Open-source code and public audit logs mean anyone can verify the
							integrity of the election.
						</p>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<Users className="size-6 text-primary" aria-hidden="true" />
						<CardTitle className="basis-full">Fair Elections</CardTitle>
					</CardHeader>
					<CardContent>
						<p className="text-muted-foreground">
							Role-based access, audit trails, and verified voter lists ensure
							only eligible students can vote once.
						</p>
					</CardContent>
				</Card>
			</div>

			{/* Technical Features */}
			<div className="space-y-4">
				<h2 className="pt-4 text-2xl font-semibold">How We Ensure Security</h2>
				<Card>
					<CardHeader>
						<CardTitle as="h3">HMAC-Protected Vote Hashing</CardTitle>
						<Badge>Tamper-Proof</Badge>
					</CardHeader>
					<CardContent>
						<p className="text-muted-foreground">
							Every vote is converted into a unique cryptographic hash using{" "}
							<strong>HMAC-SHA256</strong> (Hash-based Message Authentication
							Code), a military-grade algorithm that provides both integrity and
							authenticity verification.
						</p>
						<div className="rounded-md bg-muted p-3 font-mono text-sm break-words">
							Hash = HMAC-SHA256(electionId | ballotId | voteData | voterId |
							timestamp, SECRET_KEY)
						</div>
						<p className="text-muted-foreground">
							This deterministic hash acts as a digital fingerprint. Even the
							slightest change to vote data produces a completely different
							hash, making tampering immediately detectable.
						</p>
						<Alert>
							<p>
								<strong>Protection Against Database Manipulation:</strong> The
								HMAC secret key is never stored in the database or shared with
								the database hosting provider. This means even if someone has
								full database access, they cannot modify votes and recalculate
								valid hashes: any tampering will be immediately detected during
								verification.
							</p>
						</Alert>
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle as="h3">Database Field Encryption</CardTitle>
						<Badge>AES-256-GCM</Badge>
					</CardHeader>
					<CardContent>
						<p className="text-muted-foreground">
							Sensitive personally identifiable information is encrypted at rest
							using <strong>AES-256-GCM</strong> encryption, the same standard
							used by governments and financial institutions worldwide.
						</p>
						<ul className="list-disc space-y-2 pl-5 text-muted-foreground">
							<li>
								<strong>Student IDs are encrypted</strong> in the database,
								protecting against data breaches and unauthorized access
							</li>
							<li>
								<strong>Transparent encryption:</strong> Data is automatically
								encrypted when stored and decrypted when retrieved by the
								application
							</li>
							<li>
								<strong>Database host cannot read encrypted fields</strong>{" "}
								without the encryption key, which is never shared with them
							</li>
							<li>
								Meets compliance requirements for GDPR, FERPA, and other data
								protection regulations
							</li>
						</ul>
						<Alert>
							<p>
								<strong>Defense in depth:</strong> Even if someone gains
								unauthorized access to the database, encrypted fields remain
								protected. The encryption keys are managed separately and never
								stored in the database itself.
							</p>
						</Alert>
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle as="h3">Merkle Tree Proofs</CardTitle>
						<Badge>Mathematical Verification</Badge>
					</CardHeader>
					<CardContent>
						<p className="text-muted-foreground">
							After an election closes, all vote hashes are organized into a{" "}
							<strong>Merkle tree</strong>, a cryptographic data structure
							invented by computer scientist Ralph Merkle in 1979. This
							mathematical framework is used to verify large datasets
							efficiently and securely, including in distributed systems, secure
							file storage (IPFS), and version control systems like Git.
						</p>
						<ul className="list-disc space-y-2 pl-5 text-muted-foreground">
							<li>
								The tree creates a single <strong>root hash</strong> that
								mathematically represents all votes in the election
							</li>
							<li>
								You can verify your vote is included without revealing how you
								voted
							</li>
							<li>
								Anyone can verify that no votes were added, removed, or modified
								after the election closed
							</li>
							<li>
								Verification requires only log₂(n) hashes, making it efficient
								even for elections with thousands of votes
							</li>
						</ul>
						<Alert>
							<p>
								<strong>How it works:</strong> After voting, you receive a
								receipt with your vote hash. You can use this hash on the{" "}
								<Link href="/verify/proof" className="font-medium underline">
									verification page
								</Link>{" "}
								to generate a cryptographic proof that your vote is included in
								the Merkle tree, without revealing your choices. The
								mathematical properties of hash functions ensure this proof
								cannot be forged.
							</p>
						</Alert>
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle as="h3">Multi-Layer Tamper Protection</CardTitle>
						<Badge>Database-Agnostic Security</Badge>
					</CardHeader>
					<CardContent>
						<p className="text-muted-foreground">
							Our system employs multiple layers of protection to detect any
							vote tampering, even by database administrators:
						</p>
						<ul className="list-disc space-y-2 pl-5 text-muted-foreground">
							<li>
								<strong>HMAC Protection:</strong> Vote hashes require a secret
								key to generate, so database admins cannot recalculate valid
								hashes if they modify vote data
							</li>
							<li>
								<strong>Field Encryption:</strong> Student IDs are encrypted in
								the database using AES-256-GCM, protecting personally
								identifiable information
							</li>
							<li>
								<strong>Deterministic Verification:</strong> The same vote data
								always produces the same hash, so if data is altered, the hash
								won't match
							</li>
							<li>
								Students can check their own vote by signing in on the{" "}
								<Link href="/verify" className="font-medium underline">
									verification page
								</Link>
							</li>
						</ul>
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle as="h3">Comprehensive Audit Logging</CardTitle>
					</CardHeader>
					<CardContent>
						<p className="text-muted-foreground">
							Every action in the system is logged with tamper-proof records:
						</p>
						<div className="grid gap-4 sm:grid-cols-2">
							<div className="space-y-2">
								<h4 className="font-semibold">Logged Events Include:</h4>
								<ul className="list-disc space-y-1 pl-5 text-muted-foreground">
									<li>Election creation and modifications</li>
									<li>Ballot and candidate additions</li>
									<li>Vote submissions</li>
									<li>Voter list uploads</li>
									<li>Deadline extensions</li>
									<li>Results finalization</li>
								</ul>
							</div>
							<div className="space-y-2">
								<h4 className="font-semibold">Each Log Contains:</h4>
								<ul className="list-disc space-y-1 pl-5 text-muted-foreground">
									<li>User ID and role</li>
									<li>Exact timestamp</li>
									<li>Action performed</li>
									<li>IP address</li>
									<li>Changed data (before/after)</li>
								</ul>
							</div>
						</div>
						<p className="text-muted-foreground">
							Chief Returning Officers can review complete audit trails to
							investigate any concerns about election integrity.
						</p>
					</CardContent>
				</Card>
			</div>

			{/* Transparency Features */}
			<div className="space-y-4">
				<h2 className="pt-4 text-2xl font-semibold">Transparency & Fairness</h2>

				<Card>
					<CardHeader>
						<CardTitle as="h3">Eligible Voter Verification</CardTitle>
					</CardHeader>
					<CardContent>
						<ul className="list-disc space-y-2 pl-5 text-muted-foreground">
							<li>
								Elections are restricted to verified student lists (typically
								imported via CSV)
							</li>
							<li>
								Each student can vote exactly once per election (enforced by the
								database)
							</li>
							<li>
								Vote submissions are validated against the eligible voter list
								in real-time
							</li>
							<li>
								Supports ranked choice voting with instant runoff algorithm for
								multi-candidate races
							</li>
						</ul>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle as="h3">Public Results & Verification</CardTitle>
					</CardHeader>
					<CardContent>
						<ul className="list-disc space-y-2 pl-5 text-muted-foreground">
							<li>
								Election results are publicly viewable after the CRO finalizes
								them
							</li>
							<li>
								Detailed vote counts, percentages, and winner determination are
								transparent (including round-by-round breakdowns for ranked
								choice races)
							</li>
							<li>
								Anyone can verify votes using the public verification tools,
								with no login required
							</li>
						</ul>
					</CardContent>
				</Card>
			</div>

			{/* Open Source */}
			<Card>
				<CardHeader>
					<CardTitle as="h3">Open Source & Community Driven</CardTitle>
					<Badge>Apache 2.0 Licensed</Badge>
				</CardHeader>
				<CardContent>
					<p className="text-muted-foreground">
						This voting system is <strong>completely open source</strong> and
						available on GitHub. This means:
					</p>
					<ul className="list-disc space-y-2 pl-5 text-muted-foreground">
						<li>
							<strong>Full Code Transparency:</strong> Anyone can review the
							source code to verify there are no backdoors or vulnerabilities
						</li>
						<li>
							<strong>Security Audits:</strong> Security researchers and
							developers can audit the cryptographic implementation
						</li>
						<li>
							<strong>Community Contributions:</strong> Improvements and bug
							fixes can be submitted by anyone via pull requests
						</li>
						<li>
							<strong>Other Organizations Can Use It:</strong> Any student
							government or organization can deploy their own instance
						</li>
					</ul>
					<Alert>
						<p>
							<strong>View the code:</strong>{" "}
							<a
								href="https://github.com/csaguelph/voting"
								target="_blank"
								rel="noopener noreferrer"
								className="font-medium underline underline-offset-4"
							>
								github.com/csaguelph/voting
							</a>
						</p>
					</Alert>
				</CardContent>
			</Card>

			<p className="text-muted-foreground">
				Questions about election security? Contact the Chief Returning Officer
				or view the source code on GitHub.
			</p>
		</Page>
	);
}
