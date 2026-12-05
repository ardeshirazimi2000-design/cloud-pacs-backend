/**
 * OHIF v3 configuration for Cloud PACS.
 *
 * OHIF never talks to Orthanc directly. It reads images from the Cloud PACS API's
 * DICOMweb proxy (/dicom-web), which enforces the platform's roles and study scope.
 * The platform opens OHIF via POST /api/viewer/launch, which returns
 *   <OHIF_URL>/viewer?StudyInstanceUIDs=<uid>&token=<viewer token>
 * and OHIF sends that token as "Authorization: Bearer ..." on every DICOMweb request.
 */
// Public origin of the Cloud PACS API (scheme://host[:port]). Same origin as OHIF if served behind one Nginx.
const CLOUD_PACS_API = window.CLOUD_PACS_API || window.location.origin;
const DICOMWEB = `${CLOUD_PACS_API}/dicom-web`;

window.config = {
  routerBasename: '/',
  showStudyList: false, // studies are opened from the platform worklist only
  extensions: [],
  modes: [],
  showWarningMessageForCrossOrigin: false,
  showCPUFallbackMessage: true,
  showLoadingIndicator: true,
  strictZSpacingForVolumeViewport: true,
  defaultDataSourceName: 'cloudpacs',
  dataSources: [
    {
      namespace: '@ohif/extension-default.dataSourcesModule.dicomweb',
      sourceName: 'cloudpacs',
      configuration: {
        friendlyName: 'Cloud PACS',
        name: 'cloudpacs',
        wadoUriRoot: DICOMWEB,
        qidoRoot: DICOMWEB,
        wadoRoot: DICOMWEB,
        qidoSupportsIncludeField: false,
        supportsReject: false,
        imageRendering: 'wadors',
        thumbnailRendering: 'wadors',
        enableStudyLazyLoad: true,
        supportsFuzzyMatching: false,
        supportsWildcard: true,
        staticWado: false,
        singlepart: 'bulkdata,video',
        omitQuotationForMultipartRequest: true,
        bulkDataURI: { enabled: true, relativeResolution: 'studies' },
      },
    },
  ],
};
