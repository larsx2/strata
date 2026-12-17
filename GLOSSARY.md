# Strata — Building model exploration

This vocabulary describes how an architect finds spaces, inspects building elements and verifies answers in a read-only BIM viewer. Revit and IFC terms retain their specific meanings where they differ.

## Language

### Building information

**Building information modeling (BIM)**:
The practice of creating, coordinating and maintaining information about a built asset throughout its life.
_Avoid_: BIM as shorthand for a 3D file

**Building model**:
A structured description of a building, including its spaces, physical elements, properties and relationships. Geometry is one part of that description.
_Avoid_: Scene, rendering, drawing

**Industry Foundation Classes (IFC)**:
An open standard for exchanging information about built assets. An IFC file is one representation of a building model, not necessarily a complete copy of the authoring project.

**IFC class**:
The kind of entity defined by the IFC schema, such as `IfcSpace`, `IfcFurniture` or `IfcWall`. An object named “kitchen” can be `IfcFurniture` rather than a space.
_Avoid_: Revit category, display name

**IFC GlobalId**:
The globally unique identifier assigned to an IFC object such as a space or wall. A fresh export may regenerate identifiers, so matching across exports requires care.
_Avoid_: Room number, file-local record number

**STEP record number**:
A reference such as `#85` that identifies a record within one IFC text file. Another file can use `#85` for something entirely different.

**Revit**:
Autodesk’s BIM authoring application, in which a project can contain both a building model and its documentation.

**Geometry**:
The shape and dimensions of a modeled object. Two objects with identical geometry can have different identities and purposes.

**Placement**:
The position and orientation of an object relative to a reference frame, such as its storey.

### Location and use

**Storey**:
A spatial division of a building, such as the ground floor, that groups spaces and elements. Use storey for the building division and level for an elevation reference.
_Avoid_: Floor when it could mean a slab or floor finish

**Level**:
A reference elevation in a project. In Revit, a level can mark a storey, a roof or another significant height.

**Space**:
A defined spatial extent inside or outside a building. An IFC space may represent a room, a circulation area or another designated area.

**Room**:
An architectural space identified as a unit of use, such as a living room or entry hall. Revit Rooms and MEP Spaces are distinct even when they describe the same physical area.
_Avoid_: Treating every space as a room

**Spatial aggregation**:
A whole–part relationship between spatial objects, such as a storey and its constituent spaces.

**Spatial containment**:
The assignment of a physical object to a spatial container, such as kitchen furniture assigned to the living room. This is a recorded relationship, not a conclusion drawn from geometry.

**Recorded room use**:
The purpose explicitly assigned to a room in the model, such as meetings or storage. A room name can suggest a use without establishing it.
_Avoid_: Room name as a synonym for use

**Room number**:
A project label used to identify a room on drawings and schedules. It can change or recur and is not the room’s permanent identity.

**Room area**:
The area of a room measured under a stated boundary convention, with an area unit. A missing area is unknown, not zero.
_Avoid_: Substituting a slab area or wall surface area

### Elements and properties

**Building element**:
A modeled physical part of the building, such as a wall, door or slab. A room describes space rather than the physical parts that enclose it.

**Type**:
A shared definition, such as a 900 × 2100 mm single-flush door. An IFC type object describes common characteristics of occurrences, not their individual locations.
_Avoid_: Using type for an individual occurrence

**Occurrence**:
An individual modeled object, such as the door marked D-042. Revit calls this an instance; an IFC occurrence can exist without a linked type object.

**Property**:
A named characteristic of an object, such as a wall’s fire rating. A value may be recorded directly on an occurrence or shared through its type.

**Property set (Pset)**:
A named group of related properties. For example, `Pset_SlabCommon` can group a slab’s fire rating and load-bearing status.

**Quantity**:
A reported measurement of a particular object, such as length, area or volume. The unit comes from the quantity itself or the project’s unit for that kind of measure.

**Quantity set (Qto)**:
A named group of measurements for an object. `NetArea` in `Qto_SlabBaseQuantities` measures a slab, not the rooms above it.

### Exploring a building

**BIM viewer**:
A workspace for navigating a building model and inspecting its information without authoring changes to the building.
_Avoid_: BIM authoring tool

**Model tree**:
A navigable hierarchy of the building, its storeys, spaces and elements. It represents only part of the relationships in the model.

**Object identity**:
What distinguishes one modeled object from another within the open model, even when both have the same name or appearance.
_Avoid_: Room number, display name

**Model query**:
A question about the current building model expressed as criteria, such as meeting rooms on a particular storey with room area greater than 20 m².

**View action**:
A request to change the display without changing the building. “Highlight all windows” combines a query for windows with a view action on the matches.

**Visibility**:
Whether the viewer allows an object to be drawn. A visible object can still be behind a wall or outside the camera frame.

**Reveal**:
Make a hidden object visible again, including when an isolation excluded it. Revealing an object does not itself aim the camera at it.

**Selection**:
The objects currently chosen for inspection or action. A highlight is a visual cue and does not necessarily indicate selection.

**Highlight**:
A temporary visual emphasis on an object, such as a query match. Many objects can be highlighted while only one is selected for inspection.

**Isolation**:
A display mode in which only the chosen objects are visible. Hidden objects still belong to the model and remain available to queries.

**Exploded view**:
A temporary view that spreads individual components apart, even on a single storey. It changes only their displayed positions.

**Storey separation**:
A temporary view that moves whole storeys apart vertically in elevation order. The recorded placements and elevations stay unchanged.

**Focus**:
A camera adjustment that frames an object or group at its displayed position. Strata’s Focus action also selects and reveals the target. Inspect selects it without moving the camera, even if it has no displayable geometry.

**Query scope**:
The set of objects considered when answering a question. In Strata this is the whole loaded model unless explicitly narrowed, regardless of visibility or camera position.
_Avoid_: Assuming only visible objects are in scope

**Unknown value**:
A value the available information cannot establish. A room with unknown area is neither a confirmed match nor a confirmed nonmatch for “larger than 20 m².”

**Unassessed candidate**:
An object whose membership in the result cannot be established. For example, a meeting room with no area is unassessed for “meeting rooms over 20 m²” but matches “all meeting rooms.”

**Partial total**:
A sum of known, comparable quantities that explicitly excludes objects with missing or unusable values. A match with missing area still counts as a match. An unassessed candidate does not.
