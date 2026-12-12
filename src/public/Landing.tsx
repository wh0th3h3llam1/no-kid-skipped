import { Link } from 'react-router-dom';
import { WorkshopScene } from '../ui/SceneSlot';
import { PublicHeader } from '../ui/Chrome';
import { useStepTriggers } from '../ui/smooth';
import { Icon } from '../ui/Icon';

export function Landing() {
  useStepTriggers([]);
  return (
    <div className="public landing">
      <a className="skip" href="#main">Skip to content</a>
      <WorkshopScene mode="landing" />
      <PublicHeader />
      <main id="main" className="story">
        <section className="stop stop-hero" data-step="hero">
          <div className="plate plate-hero">
            <h1>No kid skipped this year.</h1>
            <p className="lede">Five elves find holiday toy programs. You approve every step.</p>
            <div className="row"><Link className="btn btn-dark" to="/start">Get help</Link><Link className="btn btn-ghost" to="/give">Give a gift</Link></div>
            <p className="small">Demo data: a synthetic family in ZIP 94103.</p>
          </div>
        </section>
        <section className="stop" data-step="find"><div className="plate"><h2>Scout reads the official pages</h2><p>211, Toys for Tots, Angel Tree, churches, fire stations, school districts. Every rule comes back with its quote.</p></div></section>
        <section className="stop" data-step="check"><div className="plate"><h2>No quote, no stamp</h2><p>The xAI API checks every record before you see it. A rule without the page's own words goes back to Scout.</p></div></section>
        <section className="stop" data-step="disclose"><div className="plate"><h2>Only three facts leave home</h2><p>ZIP code, household size, kids' age bands. Names, documents, ID numbers and your story stay in 1Password.</p></div></section>
        <section className="stop" data-step="approve"><div className="plate"><h2>The safe never opens for an elf</h2><p>When an elf needs to sign in, 1Password asks you on your phone and fills the login itself. The elf never sees a password.</p></div></section>
        <section className="stop" data-step="watch"><div className="plate"><h2>Quiet until something changes</h2><p>Follow-up Elf checks on a schedule and texts you only about openings, waitlists and pickup times.</p></div></section>
        <section className="stop" data-step="second">
          <div className="plate">
            <h2>When programs are full, donors step in</h2>
            <p>With your permission, a wish becomes an anonymous card. A donor buys the gift and it ships to the pickup site.</p>
            <div className="row"><Link className="btn btn-dark" to="/start">Get help <Icon name="arrow" size={16} /></Link><Link className="btn btn-ghost" to="/give">See wishes</Link></div>
          </div>
        </section>
        <footer className="foot">
          <p>No Kid Skipped. Built with Grok Bot, the xAI API, 1Password for Agents and 1Password Environments. Programs and families shown are demo data.</p>
          <p className="small">3D workshop is procedural geometry, no third-party models. Elf status orbs: thinking-orbs (MIT). Chat list pattern adapted from Magic UI Animated List (MIT).</p>
        </footer>
      </main>
    </div>
  );
}
